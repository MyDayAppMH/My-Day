/*
 * Hand-off from the Wake up card to the native alarm companion app. It is MyDay's only alarm path.
 *
 * The link carries a proposed time, HH:mm, and, once you have paired the two apps, a pairing key.
 *  - Without a valid key the companion only shows its own confirmation screen: nothing is set until you tap there.
 *  - With the key the companion sets the wake-up itself and posts a notification saying what it set.
 * The key is a random 128-bit value made by the companion. It reaches MyDay once, in the URL fragment (which a
 * browser never sends to any server), and lives only in this phone's MyDay storage. It is not part of any backup or
 * export. It goes into the intent link but NEVER into the fallback URL, so it cannot end up in a page address.
 * No webhook URLs, tokens or other settings go into the link.
 *
 * MyDay cannot read the alarm app. After a direct set, and when you tap Check, the alarm app opens MyDay with a signed
 * answer (#alarm=state.trigger.time.mac, HMAC keyed with the pairing key; the key is not in it). MyDay shows "set" only for
 * an answer that verifies and is fresh. A change you make inside the alarm app later is seen only at the next Check.
 * Without an answer MyDay says "Sent ... to the alarm app", never "Armed".
 */
(function (root) {
  'use strict';

  var PACKAGE = 'com.mydaycompanion.alarm';
  var SCHEME = 'mydayalarm';
  var HOST = 'propose';
  var TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
  var DETECT_MS = 2000;
  var KEY_RE = /^[0-9a-f]{32}$/;
  var PAIR_PREFIX = '#pair=';

  function isValidTime(t) { return typeof t === 'string' && TIME_RE.test(t); }

  /** Where Chrome returns to MyDay itself when the alarm app cannot be opened. Without a fallback, Chrome sends the
   *  person to the Play Store instead, and the page cannot tell that apart from a successful hand-over. */
  var MISSING_PARAM = 'alarmapp';
  function buildFallbackUrl(time, pageUrl) {
    if (!isValidTime(time)) throw new Error('Invalid time: ' + time);
    var u = new URL(pageUrl);
    return u.origin + u.pathname + '?' + MISSING_PARAM + '=missing&t=' + time;
  }

  function isValidKey(k) { return typeof k === 'string' && KEY_RE.test(k); }

  /** The pairing key from a page address fragment ("#pair=<32 hex>"), or null. Anything else is ignored. */
  function readPairFragment(hash) {
    if (typeof hash !== 'string' || hash.indexOf(PAIR_PREFIX) !== 0) return null;
    var k = hash.slice(PAIR_PREFIX.length);
    return isValidKey(k) ? k : null;
  }

  /** Link that only opens the alarm app's own screen. Changes nothing. */
  function buildOpenIntentUrl(fallbackUrl) {
    return 'intent://open#Intent;scheme=' + SCHEME + ';action=android.intent.action.VIEW;package=' + PACKAGE +
      (fallbackUrl ? ';S.browser_fallback_url=' + encodeURIComponent(fallbackUrl) : '') + ';end';
  }

  /** Asks the alarm app "is a wake-up set?". Only a right key gets an answer, and the answer comes back to MyDay signed. */
  function buildStatusIntentUrl(key, fallbackUrl) {
    if (!isValidKey(key)) throw new Error('Invalid pairing key');
    return 'intent://status?k=' + key + '#Intent;scheme=' + SCHEME + ';action=android.intent.action.VIEW;package=' + PACKAGE +
      (fallbackUrl ? ';S.browser_fallback_url=' + encodeURIComponent(fallbackUrl) : '') + ';end';
  }

  /** The alarm app's answer, as it arrives in the page address: #alarm=<state>.<trigger ms>.<answered-at ms>.<mac>. */
  var CALLBACK_RE = /^#alarm=(set|none|suspended)\.(\d{1,15})\.(\d{10,15})\.([0-9a-f]{32})$/;
  function readCallbackFragment(hash) {
    var m = typeof hash === 'string' ? CALLBACK_RE.exec(hash) : null;
    return m ? { state: m[1], trigger: Number(m[2]), at: Number(m[3]), mac: m[4], message: m[1] + '.' + m[2] + '.' + m[3] } : null;
  }

  /** Cancel the one upcoming alarm that rings at [triggerMs]. Same key rule as everything else; it can only cancel. */
  function buildCancelIntentUrl(key, triggerMs, fallbackUrl) {
    if (!isValidKey(key)) throw new Error('Invalid pairing key');
    if (!/^[0-9]{10,15}$/.test(String(triggerMs))) throw new Error('Invalid alarm time');
    return 'intent://cancel?k=' + key + '&t=' + triggerMs + '#Intent;scheme=' + SCHEME + ';action=android.intent.action.VIEW;package=' + PACKAGE +
      (fallbackUrl ? ';S.browser_fallback_url=' + encodeURIComponent(fallbackUrl) : '') + ';end';
  }

  /** The alarm app's list of every upcoming alarm: #alarms=<answered-at ms>.<list>.<mac>. list = "-" or kind letter + trigger ms joined by "_" (w wake-up, t tennis, o other; capital = paused). */
  var ALARMS_RE = /^#alarms=(\d{10,15})\.(-|[wtoWTO]\d{10,15}(?:_[wtoWTO]\d{10,15}){0,19})\.([0-9a-f]{32})$/;
  function readAlarmsFragment(hash) {
    var m = typeof hash === 'string' ? ALARMS_RE.exec(hash) : null;
    if (!m) return null;
    var items = m[2] === '-' ? [] : m[2].split('_').map(function (s) {
      var k = s.charAt(0);
      return { kind: k.toLowerCase(), paused: k !== k.toLowerCase(), trigger: Number(s.slice(1)) };
    });
    return { items: items, at: Number(m[1]), mac: m[3], message: m[1] + '.' + m[2] };
  }

  /** HMAC-SHA256 keyed with the pairing key (as text), first 16 bytes as hex: the same value the alarm app computes. */
  function macHex(key, message, cryptoApi) {
    var c = cryptoApi || (typeof crypto !== 'undefined' ? crypto : null);
    if (!c || !c.subtle) return Promise.reject(new Error('no crypto'));
    var enc = new TextEncoder();
    return c.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (k) { return c.subtle.sign('HMAC', k, enc.encode(message)); })
      .then(function (sig) { return Array.prototype.map.call(new Uint8Array(sig).slice(0, 16), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); });
  }

  /** Resolves true only for an answer signed with this phone's key and made a moment ago (not an old or forged address). */
  function verifyCallback(cb, key, nowMs, cryptoApi) {
    if (!cb || !isValidKey(key)) return Promise.resolve(false);
    if (cb.at > nowMs + 5 * 60 * 1000 || cb.at < nowMs - 10 * 60 * 1000) return Promise.resolve(false);
    return macHex(key, cb.message, cryptoApi).then(function (mac) {
      var diff = mac.length ^ cb.mac.length;
      for (var i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ cb.mac.charCodeAt(i);
      return diff === 0;
    }, function () { return false; });
  }

  /** Chrome intent link; same shape the app already uses for Pocket CRM. The fallback is MyDay's own page.
   *  The optional key is only ever added here, never to the fallback. */
  function buildIntentUrl(time, fallbackUrl, key) {
    if (!isValidTime(time)) throw new Error('Invalid time: ' + time);
    if (key !== undefined && key !== null && !isValidKey(key)) throw new Error('Invalid pairing key');
    return 'intent://' + HOST + '?t=' + time + (key ? '&k=' + key : '') + '#Intent;scheme=' + SCHEME +
      ';action=android.intent.action.VIEW;package=' + PACKAGE +
      (fallbackUrl ? ';S.browser_fallback_url=' + encodeURIComponent(fallbackUrl) : '') + ';end';
  }

  /** On page load: was this a fallback return? Returns the proposed time to show a "could not open" note for, else null. */
  function readMissingReturn(search) {
    var p = new URLSearchParams(search || '');
    if (p.get(MISSING_PARAM) !== 'missing') return null;
    var t = p.get('t');
    return isValidTime(t) ? t : null;
  }

  /**
   * The old path (a MacroDroid webhook link plus a path switch) is gone. Run once on load: forgets the stored link,
   * the switch, and any "Requested ..." record that came from the webhook. Returns true if anything was removed.
   * A record written by the companion path (via === 'companion') is kept.
   */
  function dropLegacySettings(settings) {
    if (!settings || typeof settings !== 'object') return false;
    var changed = false;
    ['alarmWebhook', 'alarmMode'].forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(settings, k)) { delete settings[k]; changed = true; }
    });
    var last = settings.alarmLast;
    if (last !== undefined && !(last && typeof last === 'object' && last.via === 'companion')) { delete settings.alarmLast; changed = true; }
    return changed;
  }

  function isAndroid(userAgent) { return /Android/i.test(userAgent || ''); }

  /**
   * Opens the link from a tap and reports once: 'opened' if the page was backgrounded or left within
   * DETECT_MS (Android switched to the other app), 'not-opened' otherwise (app missing, blocked, rejected).
   * env = { document, window, setTimeout, clearTimeout } so it can be tested without a browser.
   */
  function launch(url, env, done) {
    var doc = env.document, win = env.window, settled = false, timer = null;
    // Browser timer functions must be called plainly: as env.setTimeout(...) they throw "Illegal invocation".
    var setT = env.setTimeout, clearT = env.clearTimeout;
    function finish(result) {
      if (settled) return;
      settled = true;
      try { clearT(timer); } catch (e) { /* nothing to clear */ }
      doc.removeEventListener('visibilitychange', onVisibility);
      win.removeEventListener('pagehide', onLeft);
      win.removeEventListener('blur', onLeft);
      done(result);
    }
    function onVisibility() { if (doc.visibilityState === 'hidden') finish('opened'); }
    function onLeft() { finish('opened'); }
    try {
      doc.addEventListener('visibilitychange', onVisibility);
      win.addEventListener('pagehide', onLeft);
      win.addEventListener('blur', onLeft);
      timer = setT(function () { finish('not-opened'); }, DETECT_MS);
      var a = doc.createElement('a');
      a.href = url;
      a.rel = 'noopener';
      a.style.display = 'none';
      doc.body.appendChild(a);
      a.click();
      doc.body.removeChild(a);
    } catch (e) {
      finish('not-opened');
    }
  }

  var api = { PACKAGE: PACKAGE, SCHEME: SCHEME, HOST: HOST, DETECT_MS: DETECT_MS, isValidTime: isValidTime, buildIntentUrl: buildIntentUrl, buildFallbackUrl: buildFallbackUrl, readMissingReturn: readMissingReturn, dropLegacySettings: dropLegacySettings, isValidKey: isValidKey, readPairFragment: readPairFragment, buildOpenIntentUrl: buildOpenIntentUrl, buildCancelIntentUrl: buildCancelIntentUrl, readAlarmsFragment: readAlarmsFragment, buildStatusIntentUrl: buildStatusIntentUrl, readCallbackFragment: readCallbackFragment, macHex: macHex, verifyCallback: verifyCallback, MISSING_PARAM: MISSING_PARAM, isAndroid: isAndroid, launch: launch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AlarmLink = api;
})(typeof self !== 'undefined' ? self : this);

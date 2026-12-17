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
 * MyDay cannot see whether an alarm is set. It says "Sent ... to the alarm app", never "Armed".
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

  var api = { PACKAGE: PACKAGE, SCHEME: SCHEME, HOST: HOST, DETECT_MS: DETECT_MS, isValidTime: isValidTime, buildIntentUrl: buildIntentUrl, buildFallbackUrl: buildFallbackUrl, readMissingReturn: readMissingReturn, dropLegacySettings: dropLegacySettings, isValidKey: isValidKey, readPairFragment: readPairFragment, MISSING_PARAM: MISSING_PARAM, isAndroid: isAndroid, launch: launch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AlarmLink = api;
})(typeof self !== 'undefined' ? self : this);

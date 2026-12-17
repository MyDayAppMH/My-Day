/*
 * Hand-off from the Wake up card to the native alarm companion app.
 *
 * The link carries ONE thing: a proposed time, HH:mm. It cannot arm, cancel or replace anything:
 * the companion app shows the next date, time and time zone and waits for a tap on its own screen.
 * No tokens, webhook URLs or other settings ever go into this link. It is MyDay's only alarm path.
 *
 * MyDay therefore cannot know whether an alarm is set. It may say "Opened alarm app" or "Check in app",
 * never "Armed".
 */
(function (root) {
  'use strict';

  var PACKAGE = 'com.mydaycompanion.alarm';
  var SCHEME = 'mydayalarm';
  var HOST = 'propose';
  var TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
  var DETECT_MS = 2000;

  function isValidTime(t) { return typeof t === 'string' && TIME_RE.test(t); }

  /** Where Chrome returns to MyDay itself when the alarm app cannot be opened. Without a fallback, Chrome sends the
   *  person to the Play Store instead, and the page cannot tell that apart from a successful hand-over. */
  var MISSING_PARAM = 'alarmapp';
  function buildFallbackUrl(time, pageUrl) {
    if (!isValidTime(time)) throw new Error('Invalid time: ' + time);
    var u = new URL(pageUrl);
    return u.origin + u.pathname + '?' + MISSING_PARAM + '=missing&t=' + time;
  }

  /** Chrome intent link; same shape the app already uses for Pocket CRM. The fallback is MyDay's own page. */
  function buildIntentUrl(time, fallbackUrl) {
    if (!isValidTime(time)) throw new Error('Invalid time: ' + time);
    return 'intent://' + HOST + '?t=' + time + '#Intent;scheme=' + SCHEME +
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

  var api = { PACKAGE: PACKAGE, SCHEME: SCHEME, HOST: HOST, DETECT_MS: DETECT_MS, isValidTime: isValidTime, buildIntentUrl: buildIntentUrl, buildFallbackUrl: buildFallbackUrl, readMissingReturn: readMissingReturn, dropLegacySettings: dropLegacySettings, MISSING_PARAM: MISSING_PARAM, isAndroid: isAndroid, launch: launch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AlarmLink = api;
})(typeof self !== 'undefined' ? self : this);

// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../alarm-link.js');

test('accepts only HH:mm', () => {
  for (const t of ['00:00', '06:30', '07:00', '23:59', '12:05']) assert.equal(L.isValidTime(t), true, t);
  for (const t of ['24:00', '7:30', '07:60', '07:30:00', '0730', '07-30', ' 07:30', '07:30 ', '', null, undefined, 730, '٠٧:٣٠', '07:30\n', '07:3', 'aa:bb'])
    assert.equal(L.isValidTime(t), false, String(t));
});

test('intent link carries the time and nothing else', () => {
  const url = L.buildIntentUrl('07:30');
  assert.equal(url, 'intent://propose?t=07:30#Intent;scheme=mydayalarm;action=android.intent.action.VIEW;package=com.mydaycompanion.alarm;end');
  assert.equal((url.match(/\?/g) || []).length, 1);
  assert.equal(/token|key|secret|webhook|macrodroid|https?:/i.test(url), false, 'no secrets or URLs in the link');
  assert.equal(url.includes('S.browser_fallback_url'), false, 'no fallback unless one is given');
});

test('fallback returns to the same page with only a flag and the time', () => {
  const fb = L.buildFallbackUrl('07:30', 'https://mydayappmh.github.io/My-Day/index.html?source=pwa&token=SECRET#frag');
  assert.equal(fb, 'https://mydayappmh.github.io/My-Day/index.html?alarmapp=missing&t=07:30');
  assert.equal(/SECRET|token|source|frag/.test(fb), false, 'nothing from the current URL leaks into the fallback');
  const url = L.buildIntentUrl('07:30', fb);
  assert.ok(url.endsWith(';S.browser_fallback_url=' + encodeURIComponent(fb) + ';end'));
  assert.throws(() => L.buildFallbackUrl('99:99', 'https://x.test/'));
});

test('missing-app return is read back strictly', () => {
  assert.equal(L.readMissingReturn('?alarmapp=missing&t=07:30'), '07:30');
  assert.equal(L.readMissingReturn('?alarmapp=missing&t=25:00'), null);
  assert.equal(L.readMissingReturn('?alarmapp=missing'), null);
  assert.equal(L.readMissingReturn('?alarmapp=other&t=07:30'), null);
  assert.equal(L.readMissingReturn(''), null);
  assert.equal(L.readMissingReturn(undefined), null);
});

test('refuses to build a link for an invalid time', () => {
  assert.throws(() => L.buildIntentUrl('7:30'));
  assert.throws(() => L.buildIntentUrl('07:30&arm=1'));
  assert.throws(() => L.buildIntentUrl("07:30#Intent;scheme=x;end"));
});

test('detects Android', () => {
  assert.equal(L.isAndroid('Mozilla/5.0 (Linux; Android 17; Pixel 10) Chrome/140'), true);
  assert.equal(L.isAndroid('Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari'), false);
  assert.equal(L.isAndroid(undefined), false);
});

function fakeEnv() {
  const listeners = { doc: {}, win: {} };
  const clicks = [];
  const timers = [];
  const doc = {
    visibilityState: 'visible', body: { appendChild() {}, removeChild() {} },
    addEventListener: (n, f) => { listeners.doc[n] = f; }, removeEventListener: (n) => { delete listeners.doc[n]; },
    createElement: () => ({ style: {}, click() { clicks.push(this.href); } }),
  };
  const win = { addEventListener: (n, f) => { listeners.win[n] = f; }, removeEventListener: (n) => { delete listeners.win[n]; } };
  // Like the real window.setTimeout/clearTimeout: calling them as methods of any other object throws.
  const env = {
    document: doc, window: win,
    setTimeout: function (f, ms) { if (this === env) throw new TypeError('Illegal invocation'); timers.push({ f, ms }); return timers.length; },
    clearTimeout: function (i) { if (this === env) throw new TypeError('Illegal invocation'); if (timers[i - 1]) timers[i - 1].f = null; },
  };
  return { env, listeners, clicks, timers, doc };
}

test('launch: reports opened once when the page is hidden', () => {
  const { env, listeners, clicks, timers, doc } = fakeEnv();
  const results = [];
  L.launch('intent://x', env, (r) => results.push(r));
  assert.deepEqual(clicks, ['intent://x']);
  doc.visibilityState = 'hidden'; listeners.doc.visibilitychange();
  if (timers[0].f) timers[0].f(); // a late timer must not report a second time
  assert.deepEqual(results, ['opened']);
  assert.deepEqual(Object.keys(listeners.doc), [], 'listeners cleaned up');
  assert.deepEqual(Object.keys(listeners.win), []);
});

test('launch: reports not-opened when nothing leaves the page', () => {
  const { env, timers } = fakeEnv();
  const results = [];
  L.launch('intent://x', env, (r) => results.push(r));
  assert.equal(timers[0].ms, L.DETECT_MS);
  timers[0].f();
  assert.deepEqual(results, ['not-opened']);
});

test('launch: a throwing click is reported as not-opened', () => {
  const { env } = fakeEnv();
  env.document.createElement = () => { throw new Error('blocked'); };
  const results = [];
  L.launch('intent://x', env, (r) => results.push(r));
  assert.deepEqual(results, ['not-opened']);
});

test('launch: works with browser-style timer functions that reject being called as methods', () => {
  const { env, timers, clicks } = fakeEnv();
  const results = [];
  assert.doesNotThrow(() => L.launch('intent://x', env, (r) => results.push(r)));
  assert.equal(clicks.length, 1, 'the link was actually clicked');
  assert.equal(timers.length, 1, 'the not-opened timer was armed');
});

test('launch: never throws and always reports, even if the environment is broken', () => {
  const { env } = fakeEnv();
  env.setTimeout = () => { throw new Error('broken'); };
  const results = [];
  assert.doesNotThrow(() => L.launch('intent://x', env, (r) => results.push(r)));
  assert.deepEqual(results, ['not-opened']);
});

// ---- the webhook path is gone: only the companion remains ----

test('dropLegacySettings forgets the webhook link, the path switch and any webhook "Requested" record', () => {
  const s = { theme: 'dark', alarmTimes: ['06:30', '07:00', '07:30'], alarmWebhook: 'https://example.invalid/secret', alarmMode: 'webhook', alarmLast: { time: '07:00', at: 1 } };
  assert.equal(L.dropLegacySettings(s), true);
  assert.deepEqual(s, { theme: 'dark', alarmTimes: ['06:30', '07:00', '07:30'] });
});

test('dropLegacySettings also clears a stored "companion" switch and keeps the companion record and quick times', () => {
  const last = { time: '06:30', at: 5, via: 'companion' };
  const s = { alarmMode: 'companion', alarmLast: last, alarmTimes: ['05:00', '06:00', '07:00'], hiddenCals: ['x'] };
  assert.equal(L.dropLegacySettings(s), true);
  assert.deepEqual(s, { alarmLast: last, alarmTimes: ['05:00', '06:00', '07:00'], hiddenCals: ['x'] });
});

test('dropLegacySettings is idempotent and changes nothing on clean or odd input', () => {
  const clean = { theme: 'light', alarmLast: { time: '07:00', at: 1, via: 'companion' } };
  const copy = JSON.parse(JSON.stringify(clean));
  assert.equal(L.dropLegacySettings(clean), false);
  assert.deepEqual(clean, copy);
  const once = { alarmWebhook: 'x' };
  assert.equal(L.dropLegacySettings(once), true);
  assert.equal(L.dropLegacySettings(once), false);
  for (const bad of [null, undefined, 5, 'x']) assert.equal(L.dropLegacySettings(bad), false);
  const nullLast = { alarmLast: null };
  assert.equal(L.dropLegacySettings(nullLast), true, 'a null record is junk and is dropped');
  assert.equal('alarmLast' in nullLast, false);
});

test('MyDay no longer contains a webhook alarm path, a path switch, or a MacroDroid address', () => {
  const fs = require('node:fs'), path = require('node:path');
  const root = path.join(__dirname, '..');
  const app = fs.readFileSync(path.join(root, '1-myday-weather-only.js'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const [name, text] of [['app', app], ['index.html', page]]) {
    assert.doesNotMatch(text, /macrodroid/i, name + ' mentions MacroDroid');
    assert.doesNotMatch(text, /alarmHook|alarmWebhook|alarmMode|sendWake/, name + ' still has the webhook path');
    assert.doesNotMatch(text, /trigger\.macrodroid/i, name + ' still calls the webhook host');
  }
  // the only network call an alarm tap can cause would be a fetch near the alarm code: there must be none
  const alarmBlock = app.slice(app.indexOf('wake-up alarm:'), app.indexOf('function openWakePicker'));
  assert.ok(alarmBlock.length > 500, 'alarm block found');
  assert.doesNotMatch(alarmBlock, /fetch\(|XMLHttpRequest|sendBeacon/);
});

test('the app runs the cleanup when it loads settings', () => {
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '1-myday-weather-only.js'), 'utf8');
  assert.match(app, /AlarmLink\.dropLegacySettings\(s\.settings\)/);
});

// ---- pairing key (direct set) ----
const KEY = '00112233445566778899aabbccddeeff';

test('the pairing key is read only from an exact #pair=<32 hex> fragment', () => {
  assert.equal(L.readPairFragment('#pair=' + KEY), KEY);
  for (const h of ['', '#', '#pair=', '#pair=' + KEY.toUpperCase(), '#pair=' + KEY + '0', '#pair=' + KEY.slice(1), '#pair=zz' + KEY.slice(2),
    '#x=1&pair=' + KEY, ' #pair=' + KEY, '#pair=' + KEY + '&x=1', '#pair=' + KEY + '\n', null, undefined, 7])
    assert.equal(L.readPairFragment(h), null, String(h));
});

test('intent link adds the key after the time and never anywhere else', () => {
  const fb = L.buildFallbackUrl('07:30', 'https://mydayappmh.github.io/My-Day/');
  const url = L.buildIntentUrl('07:30', fb, KEY);
  assert.ok(url.startsWith('intent://propose?t=07:30&k=' + KEY + '#Intent;scheme=mydayalarm;'));
  assert.equal(url.split(KEY).length - 1, 1, 'the key appears exactly once');
  assert.equal(fb.includes(KEY), false, 'the key never goes into the fallback address');
  assert.equal(decodeURIComponent(url.split('S.browser_fallback_url=')[1]).includes(KEY), false);
  assert.equal(L.buildIntentUrl('07:30', fb, null), L.buildIntentUrl('07:30', fb), 'no key: the link is unchanged');
});

test('a malformed key is refused, not sent', () => {
  for (const k of ['abc', KEY.toUpperCase(), KEY + '0', KEY.slice(0, 31), '07:30&arm=1', KEY.slice(0, 30) + '#I', 7, {}])
    assert.throws(() => L.buildIntentUrl('07:30', undefined, k), String(k));
});

test('key helpers validate strictly', () => {
  assert.equal(L.isValidKey(KEY), true);
  for (const k of ['', KEY + '0', KEY.slice(1), KEY.replace('0', 'g'), null, undefined, 123]) assert.equal(L.isValidKey(k), false, String(k));
});

test('pairing wiring in the app: key saved from the fragment, stripped from the address, not in backups', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(require('node:path').join(__dirname, '..', '1-myday-weather-only.js'), 'utf8');
  assert.match(src, /readPairFragment\(location\.hash\)/);
  assert.match(src, /replaceState\(null, '', location\.pathname \+ location\.search\)/, 'fragment is removed after reading');
  const backup = src.slice(src.indexOf('function backupObject'), src.indexOf('function mergeBackup'));
  assert.equal(/alarmKey|settings/.test(backup), false, 'the key is never part of a backup or export');
  const calls = src.match(/buildFallbackUrl\([^)]*\)/g) || [];
  assert.ok(calls.length >= 1 && calls.every(c => !/key/i.test(c)), 'the fallback is built without the key');
  assert.equal(/console\.(log|info|warn|error)\([^)]*alarmKey/.test(src), false, 'the key is never logged');
});

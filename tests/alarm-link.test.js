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

// ---- signed answer from the alarm app, Open and Check ----
// Vectors computed with Python hmac/hashlib; the Android unit tests use the same two.
const NOW = 1797570000000;
const SET_MAC = 'c7438bb60bb49ce398564a804582ac80', NONE_MAC = '5c5fdffae8f9409d782d9de31b880cba';

test('macHex matches the independent HMAC vectors', async () => {
  assert.equal(await L.macHex(KEY, 'set.1797573600000.1797570000000'), SET_MAC);
  assert.equal(await L.macHex(KEY, 'none.0.1797570000000'), NONE_MAC);
});

test('the answer address is read strictly', () => {
  const ok = L.readCallbackFragment('#alarm=set.1797573600000.1797570000000.' + SET_MAC);
  assert.deepEqual([ok.state, ok.trigger, ok.at, ok.mac], ['set', 1797573600000, 1797570000000, SET_MAC]);
  assert.equal(L.readCallbackFragment('#alarm=none.0.1797570000000.' + NONE_MAC).state, 'none');
  for (const h of ['', '#alarm=', '#alarm=set.1.2.' + SET_MAC, '#alarm=armed.1797573600000.1797570000000.' + SET_MAC, '#alarm=set.1797573600000.1797570000000.' + SET_MAC.toUpperCase(),
    '#alarm=set.1797573600000.1797570000000.' + SET_MAC + '0', '#alarm=set.1797573600000.1797570000000.' + SET_MAC.slice(1), ' #alarm=set.1797573600000.1797570000000.' + SET_MAC,
    '#alarm=set.1797573600000.1797570000000.' + SET_MAC + '&x=1', '#pair=' + KEY, null, undefined, 5])
    assert.equal(L.readCallbackFragment(h), null, String(h));
});

test('only a fresh answer signed with this phone\'s key is believed', async () => {
  const good = L.readCallbackFragment('#alarm=set.1797573600000.1797570000000.' + SET_MAC);
  assert.equal(await L.verifyCallback(good, KEY, NOW), true);
  assert.equal(await L.verifyCallback(good, KEY, NOW + 9 * 60 * 1000), true, 'a few minutes later is fine');
  assert.equal(await L.verifyCallback(good, KEY, NOW + 11 * 60 * 1000), false, 'an old address is not believed');
  assert.equal(await L.verifyCallback(good, KEY, NOW - 6 * 60 * 1000), false, 'an answer from the future is not believed');
  assert.equal(await L.verifyCallback(good, '11112233445566778899aabbccddeeff', NOW), false, 'another key');
  assert.equal(await L.verifyCallback(good, null, NOW), false, 'not paired');
  assert.equal(await L.verifyCallback(null, KEY, NOW), false);
  // forged: right shape, changed trigger time or state, or someone else's mac
  for (const h of ['#alarm=set.1797577200000.1797570000000.' + SET_MAC, '#alarm=none.1797573600000.1797570000000.' + SET_MAC, '#alarm=set.1797573600000.1797570000000.' + NONE_MAC,
    '#alarm=set.1797573600000.1797570000001.' + SET_MAC])
    assert.equal(await L.verifyCallback(L.readCallbackFragment(h), KEY, NOW), false, h);
});

test('Open and Status links: Open carries nothing, Status only the key, never in the fallback', () => {
  const fb = L.buildFallbackUrl('07:30', 'https://mydayappmh.github.io/My-Day/');
  const open = L.buildOpenIntentUrl(fb);
  assert.ok(open.startsWith('intent://open#Intent;scheme=mydayalarm;action=android.intent.action.VIEW;package=com.mydaycompanion.alarm;'));
  assert.equal(/[?&]|k=|key/i.test(open.split('S.browser_fallback_url')[0]), false, 'no parameters in the Open link');
  const st = L.buildStatusIntentUrl(KEY, fb);
  assert.ok(st.startsWith('intent://status?k=' + KEY + '#Intent;'));
  assert.equal(st.split(KEY).length - 1, 1);
  assert.equal(decodeURIComponent(st.split('S.browser_fallback_url=')[1]).includes(KEY), false);
  assert.throws(() => L.buildStatusIntentUrl('nope', fb));
  assert.throws(() => L.buildStatusIntentUrl(null, fb));
});

test('wiring: "Open alarm app" only opens the app; the card shows an answer only after verification', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(require('node:path').join(__dirname, '..', '1-myday-weather-only.js'), 'utf8');
  assert.match(src, /a === 'wake-open'\) openAlarmApp\(\)/, 'Open must not send a time');
  assert.match(src, /a === 'wake-check'\) checkAlarm\(\)/);
  const block = src.slice(src.indexOf('readCallbackFragment(location.hash)'), src.indexOf('const isPaired'));
  assert.match(block, /verifyCallback\(cb, S\.settings\.alarmKey, Date\.now\(\)\)\.then\(ok => \{\s*if \(!ok\) return;/, 'nothing is stored unless the answer verifies');
  assert.match(block, /replaceState/, 'the answer is removed from the address');
  const openFn = src.slice(src.indexOf('function openAlarmApp'), src.indexOf('function cancelAlarm'));
  assert.equal(/buildIntentUrl|alarmKey/.test(openFn), false, 'Open sends neither a time nor the key');
});

test('wiring: an alarm answer keeps the view steady (scroll to the card, no refetch of fresh data), and only after it verified', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(require('node:path').join(__dirname, '..', '1-myday-weather-only.js'), 'utf8');
  const block = src.slice(src.indexOf('readCallbackFragment(location.hash)'), src.indexOf('const isPaired'));
  assert.match(block, /if \(!ok\) return;[\s\S]*showWakeCard\(\)/, 'scrolling only follows a verified answer');
  assert.match(block, /alarmReturn = true/);
  assert.match(src, /const quickReturn = alarmReturn && !!S\.cache\[viewDate\] && Date\.now\(\) - S\.cache\[viewDate\]\.at < 10 \* 60 \* 1000/, 'only skips when the data is under 10 minutes old');
  assert.match(src, /if \(!quickReturn\) refreshMadridWeather\(\)/);
  assert.match(src, /if \(!quickReturn\) loadIntake\(30\)/);
  assert.match(src, /if \(connected\(\) && !quickReturn\)/);
  assert.match(src, /id="wakeCard"/);
  const normalBoot = src.slice(src.indexOf('const quickReturn'), src.indexOf("document.addEventListener('visibilitychange', () => {\n  if (document.visibilityState !== 'visible') return;"));
  assert.equal((normalBoot.match(/quickReturn/g) || []).length >= 4, true);
});

// ---- list of set alarms, and cancelling from MyDay ----
// Vectors computed with Python hmac/hashlib; the Android unit tests use the same three.
const AL_MAC = '0a93b709cdd98ba3d558e78f5ee5d774', AL_NONE = '97e1f799214cf7e9558d1059809f930d', AL_PAUSED = '097a612e7464212034e2c4153e2ad0b9';
const AL = '#alarms=1797570000000.w1797573600000_t1798966680000.' + AL_MAC;

test('alarms reply: macHex matches the independent vectors', async () => {
  assert.equal(await L.macHex(KEY, '1797570000000.w1797573600000_t1798966680000'), AL_MAC);
  assert.equal(await L.macHex(KEY, '1797570000000.-'), AL_NONE);
  assert.equal(await L.macHex(KEY, '1797570000000.W1797573600000_o1797570600000'), AL_PAUSED);
});

test('alarms reply is read strictly', () => {
  const ok = L.readAlarmsFragment(AL);
  assert.deepEqual(ok.items, [{ kind: 'w', paused: false, trigger: 1797573600000 }, { kind: 't', paused: false, trigger: 1798966680000 }]);
  assert.equal(ok.at, 1797570000000);
  assert.deepEqual(L.readAlarmsFragment('#alarms=1797570000000.-.' + AL_NONE).items, []);
  const p = L.readAlarmsFragment('#alarms=1797570000000.W1797573600000_o1797570600000.' + AL_PAUSED).items;
  assert.deepEqual(p.map(x => [x.kind, x.paused]), [['w', true], ['o', false]]);
  const long = Array.from({ length: 21 }, (_, i) => 't' + (1797570000000 + i)).join('_');
  for (const h of ['', '#alarms=', '#alarms=1797570000000..' + AL_MAC, '#alarms=1797570000000.x1797573600000.' + AL_MAC, '#alarms=1797570000000.w5.' + AL_MAC,
    '#alarms=1797570000000.w1797573600000_.' + AL_MAC, '#alarms=1797570000000.w1797573600000__t1798966680000.' + AL_MAC, '#alarms=1797570000000.w1797573600000,t1798966680000.' + AL_MAC,
    '#alarms=1797570000000.' + long + '.' + AL_MAC, AL.toUpperCase(), AL + '0', ' ' + AL, AL + '&x=1', null, undefined, 7])
    assert.equal(L.readAlarmsFragment(h), null, String(h).slice(0, 60));
});

test('alarms reply: only a fresh answer signed with this key is believed; a changed list or time is not', async () => {
  const good = L.readAlarmsFragment(AL), NOW = 1797570000000;
  assert.equal(await L.verifyCallback(good, KEY, NOW), true);
  assert.equal(await L.verifyCallback(good, KEY, NOW + 11 * 60 * 1000), false);
  assert.equal(await L.verifyCallback(good, '11112233445566778899aabbccddeeff', NOW), false);
  for (const h of ['#alarms=1797570000000.w1797577200000_t1798966680000.' + AL_MAC, '#alarms=1797570000000.w1797573600000.' + AL_MAC, '#alarms=1797570000000.w1797573600000_t1798966680000_t1798966680001.' + AL_MAC,
    '#alarms=1797570000001.w1797573600000_t1798966680000.' + AL_MAC, '#alarms=1797570000000.-.' + AL_MAC, '#alarms=1797570000000.W1797573600000_t1798966680000.' + AL_MAC])
    assert.equal(await L.verifyCallback(L.readAlarmsFragment(h), KEY, NOW), false, h);
});

test('cancel link: key and time only, key never in the fallback, bad input refused', () => {
  const fb = L.buildFallbackUrl('07:30', 'https://mydayappmh.github.io/My-Day/');
  const u = L.buildCancelIntentUrl(KEY, 1797573600000, fb);
  assert.ok(u.startsWith('intent://cancel?k=' + KEY + '&t=1797573600000#Intent;scheme=mydayalarm;action=android.intent.action.VIEW;package=com.mydaycompanion.alarm;'));
  assert.equal(u.split(KEY).length - 1, 1);
  assert.equal(decodeURIComponent(u.split('S.browser_fallback_url=')[1]).includes(KEY), false);
  for (const bad of ['abc', '5', '-1', '1797573600000;end', '1797573600000&k=x', 1.5, null, undefined, ''])
    assert.throws(() => L.buildCancelIntentUrl(KEY, bad, fb), String(bad));
  assert.throws(() => L.buildCancelIntentUrl('nope', 1797573600000, fb));
  assert.throws(() => L.buildCancelIntentUrl(null, 1797573600000, fb));
});

test('wiring: Cancel needs two taps, only sends for a paired phone, and a verified list replaces the old status', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(require('node:path').join(__dirname, '..', '1-myday-weather-only.js'), 'utf8');
  const h = src.slice(src.indexOf("closest('[data-wake-cancel]')"), src.indexOf('function checkAlarm'));
  assert.match(h, /if \(wakeCancelArmed === t\) \{ wakeCancelArmed = null; render\(\); cancelAlarm\(t\); return; \}/, 'second tap cancels and resets the button');
  assert.match(h, /wakeCancelArmed = t; render\(\)/, 'first tap only arms it');
  assert.match(h, /5000/, 'the arm expires');
  const c = src.slice(src.indexOf('function cancelAlarm'), src.indexOf("document.addEventListener('click', ev => {\n  const b = ev.target.closest && ev.target.closest('[data-wake-cancel]')"));
  assert.match(c, /!isPaired\(\)\) \{ openAlarmApp\(\); return; \}/, 'unpaired never sends a cancel');
  const block = src.slice(src.indexOf('readAlarmsFragment(location.hash)'), src.indexOf('const isPaired'));
  assert.match(block, /verifyCallback\(cb, S\.settings\.alarmKey, Date\.now\(\)\)\.then\(ok => \{\s*if \(!ok\) return;/);
  assert.match(block, /alarms: cb\.items/);
  assert.match(src, /x\.trigger > Date\.now\(\)/, 'an alarm that already rang is not offered for cancelling');
});


'use strict';
const BUILD = '2026-12-19.calendar-refresh.1';
const STORE_KEY = 'myday.v1';
const MEETINGS_DB_URL = 'https://www.notion.so/6311b06337a4468bb661111f32c063b2';
const TASKS_DB_URL = 'https://www.notion.so/2e2e528fadf88195bcedf39c537ae294';
// Other apps. On Android an intent link asks the phone to open the app itself (the installed Pocket CRM, the LinkedIn app) and falls back to the web page when it is not installed.
const POCKET_CRM_URL = 'https://contact-capture.matthias-homan.workers.dev/';
const LINKEDIN_URL = 'https://www.linkedin.com/feed/';
const RANKINGS_URL = 'https://matthias-sport.github.io/racket-rankings-app/';
const RANKINGS_PACKAGE = 'org.chromium.webapk.a0d7a67882b031cc1_v2'; // the installed Racket Rankings app (chrome://webapks lists it)
const LIBRARY_URL = 'https://librarymh.github.io/library-app/';
const GOLF_URL = 'https://golfcaddie-ai.github.io/golfcaddie-ai/';
const CALORIE_URL = 'https://caloriesin-n-out.github.io/Calorie-tracker/';
const GYM_URL = 'https://gymmh.github.io/gym-app/';
const GYM_PACKAGE = 'org.chromium.webapk.a09d48c4912ac408f_v2'; // the installed Gym app (chrome://webapks lists it)
const POCKET_CRM_PACKAGE = 'org.chromium.webapk.a5bf4b8d4443f6622_v2'; // the installed Pocket CRM app (Chrome's chrome://webapks lists it)
const intentLink = (url, pkg) => { const u = new URL(url); return `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${u.protocol.replace(':', '')};action=android.intent.action.VIEW;${pkg ? `package=${pkg};` : ''}S.browser_fallback_url=${encodeURIComponent(url)};end`; };
const DEFAULT_SUPPS = ['Omega 3', 'Curcuma', 'Magnesium', 'Vitamin D', 'Q10', 'Vitamin C', 'Longevity Mix'];
const suppList = () => (Array.isArray(S.settings.supplements) && S.settings.supplements.length ? S.settings.supplements : DEFAULT_SUPPS);
const suppsTaken = r => (r && Array.isArray(r.supps) ? r.supps : []);
const suppAll = r => { const l = suppList(); return l.length > 0 && l.every(x => suppsTaken(r).includes(x)); };
/** Consecutive days, ending on the given day, on which every supplement on your list was ticked. */
function suppStreak(date) { let n = 0; for (let d = date; suppAll(S.reviews[d]); d = addDays(d, -1)) n++; return n; }
const DRINKS = [['beer', 'Beer'], ['wine', 'Wine'], ['long', 'Long drink'], ['shot', 'Shot']];
const GLASS_ML = 250; // one tap on Water is one glass
const drinkTotal = r => DRINKS.reduce((n, [k]) => n + ((r.drinks || {})[k] || 0), 0);
const drank = r => !!(r && (r.alcohol || drinkTotal(r) > 0));
const MOODS = [['😞', 'Rough'], ['🙁', 'Meh'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];
const BASE_TAGS = ['Work', 'Social', 'Family', 'Errands', 'Learning', 'Reading', 'Rest', 'Travel', 'Outdoors', 'Creative'];
const SPORT_TAGS = ['Run', 'Walk', 'Gym', 'Golf 9', 'Golf 18', 'Golf Indoor', 'Tennis', 'Padel', 'Golf', 'Class'];
const isSport = r => (r.tags || []).some(t => t === 'Sport' || SPORT_TAGS.includes(t)); // 'Sport' kept so older entries still count
const WORK_START = 9, WORK_END = 18; // window used to find your longest free block
const HH = 52, LW = 46; // timeline: pixels per hour, width of the hour labels

/* ---------- compact Madrid weather, no device location ---------- */
const MADRID_WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=40.4168&longitude=-3.7038&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max&timezone=Europe%2FMadrid&forecast_days=4';
let madridWeather = null, madridWeatherAt = 0, madridWeatherBusy = false, madridWeatherError = false, madridWeatherAttempt = 0;
function weatherWords(code) {
  if (code === 0) return 'clear'; if (code <= 3) return 'cloudy'; if (code <= 48) return 'fog';
  if (code <= 57) return 'drizzle'; if (code <= 67) return 'rain'; if (code <= 77) return 'snow';
  if (code <= 82) return 'showers'; if (code <= 86) return 'snow showers'; return 'thunderstorms';
}
function weatherContents() {
  if (!madridWeather) return `<span class="muted">Madrid weather · ${madridWeatherError ? 'unavailable' : 'loading…'}</span>`;
  const w = madridWeather, old = madridWeatherError || Date.now() - madridWeatherAt > 60 * 60 * 1000;
  const outlook = w.daily.time.slice(1, 4).map((d, i) => `${parseYmd(d).toLocaleDateString('en-GB', {weekday:'short'})} ${Math.round(w.daily.temperature_2m_max[i+1])}° ${weatherWords(w.daily.weather_code[i+1])}`).join(' · ');
  return `<div>${Math.round(w.current.temperature_2m)}° and ${weatherWords(w.current.weather_code)} in Madrid · wind ${Math.round(w.current.wind_speed_10m)} km/h</div><div class="muted">${esc(outlook)}</div><span class="muted" style="font-size:11px">${old ? 'Last update' : 'As of'} ${esc((old ? w.current.time.replace('T',' ') : w.current.time.slice(11,16)))} Madrid${old ? ' · refresh unavailable' : ''} · <a href="https://open-meteo.com/" target="_blank" rel="noopener" class="muted">Open-Meteo</a></span>`;
}
function weatherHtml() { return viewDate === today() ? `<div id="dayWeather" style="font-size:13px;line-height:1.5;margin:8px 2px 10px" aria-live="polite">${weatherContents()}</div>` : ''; }
async function refreshMadridWeather() {
  if (madridWeatherBusy || (madridWeatherAttempt && Date.now() - madridWeatherAttempt < 30*60*1000)) return;
  madridWeatherBusy = true; madridWeatherAttempt = Date.now();
  try {
    const r = await fetch(MADRID_WEATHER_URL, {signal: AbortSignal.timeout(10000)});
    if (!r.ok) throw Error('Weather unavailable');
    const w = await r.json();
    if (!w.current || !Number.isFinite(w.current.temperature_2m) || !Number.isFinite(w.current.wind_speed_10m) || !Number.isFinite(w.current.weather_code) || !w.daily || w.daily.time.length < 4 || !w.daily.temperature_2m_max.every(Number.isFinite) || !w.daily.weather_code.every(Number.isFinite)) throw Error('Incomplete forecast');
    madridWeather = w; madridWeatherAt = Date.now(); madridWeatherError = false;
  } catch { madridWeatherError = true; }
  finally { madridWeatherBusy = false; const el = $('dayWeather'); if (el) el.innerHTML = weatherContents(); }
}


/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
function ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
const today = () => ymd(new Date());
function weekStart(s) { return addDays(s, -((parseYmd(s).getDay() + 6) % 7)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmt(n) { return Math.round(n).toLocaleString(); }
function dur(min) { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`; }
const timeStr = iso => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function dayLabel(s) {
  const t = today();
  if (s === t) return 'Today'; if (s === addDays(t, 1)) return 'Tomorrow'; if (s === addDays(t, -1)) return 'Yesterday';
  return parseYmd(s).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}
const longDate = s => parseYmd(s).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = s => parseYmd(s).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
const evKey = e => `${e.uid}|${e.start}`;
const dueDay = t => (t.due ? t.due.slice(0, 10) : null);
const hasTime = t => !!t.due && t.due.includes('T');
const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
const minutesIn = (date, iso) => (Date.parse(iso) - parseYmd(date).getTime()) / 6e4; // minutes since midnight of `date`
const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
function untilStr(ms) { const m = Math.max(1, Math.round(ms / 6e4)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; }
function ago(d) {
  const n = Math.round((Date.now() - Date.parse(d)) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago` : n < 60 ? `${Math.round(n / 7)} weeks ago` : `${Math.round(n / 30)} months ago`;
}
function mailTime(ms) {
  const d = new Date(ms);
  return ymd(d) === today() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/* ---------- state ---------- */
function blank() { return { reviews: {}, prep: {}, health: {}, cache: {}, tasks: null, inbox: null, tags: [], crypto: { holdings: [], quotes: {}, at: 0 }, intake: {}, settings: { baseUrl: '', appKey: '', intakeUrl: '', intakeKey: '', theme: 'dark', hideBalances: false, weekDays: 7, hiddenCals: [] }, status: {}, healthAt: 0, demo: false }; }
function applySharedBlueMigration(settings) {
  if (settings.sharedBlue20261123) return false;
  settings.calColors = Object.assign({}, settings.calColors, { 'anaymatti@gmail.com': 0 });
  settings.sharedBlue20261123 = true;
  return true;
}
function load() {
  try { const o = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); const s = Object.assign(blank(), o); s.settings = Object.assign(blank().settings, o.settings); const migrated = [applySharedBlueMigration(s.settings), typeof AlarmLink !== 'undefined' && AlarmLink.dropLegacySettings(s.settings)]; if (migrated.some(Boolean)) setTimeout(save, 0); return s; }
  catch { return blank(); }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
  catch { toast('Could not save: browser storage is full or blocked.'); }
}
let S = load();
// The gratitude journal counts missed days and the streak only from the day it first runs here.
if (!S.settings.gratefulSince) { S.settings.gratefulSince = today(); save(); }
let view = 'today';
let viewDate = today();
let reviewDate = addDays(today(), -1); // the review is about the previous day, so the steps and calendar are complete
let lastToday = today();
// A phone app can stay open past midnight: move "today" along so the Day tab does not keep showing yesterday.
function rollDay() {
  const t = today();
  if (t === lastToday) return false;
  if (viewDate === lastToday) { viewDate = t; didScroll = false; }
  lastToday = t; return true;
}
let sbMsg = null, sbList = null;
async function sbRefresh(quiet) {
  if (!SharedBackup.configured()) { sbList = null; return; }
  try { sbList = await SharedBackup.list(); if (!quiet) sbMsg = { ok: true, text: 'Connected.' }; } catch (e) { sbList = null; sbMsg = { ok: false, text: e.message }; }
  if (view === 'settings') renderAfterRefresh();
}
let histDays = 30, mailFilter = 'all', loading = false, didScroll = false;

function applyTheme() {
  const t = ['dark', 'light', 'auto'].includes(S.settings.theme) ? S.settings.theme : 'dark';
  document.documentElement.dataset.theme = t;
  const light = t === 'light' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
  $('themeColor').setAttribute('content', light ? '#f4f4f5' : '#111113');
}

/* ---------- sports week: plans are private, explicit calendar add confirms done ---------- */
let sportsDate=weekStart(today()),sportsBusy=false,sportsError='';
S.sports=Object.assign({plans:{},weeks:{}},S.sports||{});
const sportId=()=>crypto.randomUUID();
const sportsKinds=['Gym','Run','Tennis','Padel','Golf'];
const sportsMarker=id=>'[myday-activity:'+id+']';
const sportsClassTime=iso=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
const sportsDay=iso=>!String(iso).includes('T')?String(iso).slice(0,10):new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
function sportsPersist(){save();}
function sportsWeek(){return S.sports.weeks[sportsDate]||null;}
function sportOf(e){
 const t=String(e.title||'');if(/^Class · /i.test(t))return 'Class';
 if(/^(book|booking|reserve|reserva|deadline|remember|reminder)\b/i.test(t)||/Reserva Tenis|Green Fee/i.test(t))return '';
 if(/\b(gym|gimnasio)\b/i.test(t))return 'Gym';
 if(/\b(run|running|carrera)\b/i.test(t))return 'Run';if(/\b(walk|walking|caminar)\b/i.test(t))return 'Walk';
 if(/\b(tennis|tenis)\b/i.test(t))return 'Tennis';
 if(/\b(padel|pádel|PTG)\b/i.test(t))return 'Padel';
 if(/\b(golf)\b/i.test(t))return 'Golf';return '';
}
function sportsReconcile(events,at){
 for(const p of Object.values(S.sports.plans)){
  if(p.deleted)continue;
  const found=events.find(e=>(p.existingEvent?(e.id===p.event?.id):(e.description||'').includes(sportsMarker(p.id))));
  if(found){p.event={id:found.id,uid:found.uid,start:found.start,link:found.link};if(p.kind==='Class'){p.calendarPlaced=true;p.date=sportsDay(found.start);p.time=sportsClassTime(found.start);if(found.end)p.endTime=sportsClassTime(found.end)}else p.confirmed=true;p.uncertain=false;p.canceled=false;p.actualDate=sportsDay(found.start);p.updatedAt=at;}
  else if((p.confirmed||p.calendarPlaced||p.uncertain)&&p.actualDate>=sportsDate&&p.actualDate<addDays(sportsDate,7)){
   if(p.kind==='Class')p.calendarPlaced=false;else p.confirmed=false;p.uncertain=true;p.canceled=true;p.updatedAt=at;
  }
 }
}
async function loadSportsWeek(){
 if(!connected()){sportsError=S.demo?'Demo mode: no calendar writes.':'Connect MyDay to Google in Settings to load matches and confirm activities.';render();return}
 sportsBusy=true;sportsError='';render();const requested=sportsDate;
 try{
  const from=parseYmd(requested).toISOString(),to=parseYmd(addDays(requested,7)).toISOString();
  const d=await api(`/api/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  if(!Array.isArray(d.events))throw Error('Calendar response was incomplete.');
  if(d.errors?.length)throw Error('Some calendars could not refresh. Keeping the previous copy; completion has not been changed.');
  const at=Date.now();S.sports.weeks[requested]={at,events:d.events};
  if(requested===sportsDate&&d.events.length<100)sportsReconcile(d.events,at);else if(d.events.length>=100)sportsError='This busy week may be incomplete. Missing entries are not treated as canceled.';
  save();
 }catch(e){sportsError=e.message}finally{sportsBusy=false;if(view==='sports')render()}
}
/* ---------- Garmin Connect: completed activities (read only) ---------- */
// MyDay never edits existing calendar entries for Garmin. It matches each Garmin activity to an entry that is already
// there and shows the numbers on it. Only an unmatched recent run gets a new completed entry (one per Garmin activity).
S.garmin=Object.assign({at:0,acts:[],error:'',made:{},tried:{}},S.garmin||{});
let garminBusy=false;
const GARMIN_RE={Run:/\b(run|running|carrera|correr)\b/i,Golf:/\bgolf\b/i,Racket:/\b(tennis|tenis|padel|pádel|PTG)\b/i};
const GARMIN_BOOK={Run:null,Golf:/green\s*fee/i,Racket:/reserva\s+tenis/i};
const GARMIN_SKIP=/^(book|booking|reserve|reserva|deadline|remember|reminder)\b|^Class · /i;
const GARMIN_MARK=id=>'[myday-activity:garmin-'+id+']';
function garminLine(a){
 const m=Math.round(a.durationS/60),t=m>=60?`${Math.floor(m/60)}h ${String(m%60).padStart(2,'0')}m`:`${m} min`;
 return [t,a.kind==='Run'&&a.distanceM?`${(a.distanceM/1000).toFixed(2)} km`:'',a.calories?`${a.calories} kcal`:'',a.avgHR?`HR ${a.avgHR} avg${a.maxHR?' / '+a.maxHR+' max':''}`:''].filter(Boolean).join(' · ');
}
// The same entry on two calendars (e.g. padel in your calendar and the shared one) shows once; the shared copy wins. Nothing is deleted.
function dedupeEvents(events){
 const seen=new Map(),out=[],shared=e=>/anaymatti/i.test(e.calendar||'');
 for(const e of events||[]){
  if(e.allDay||!e.start||!e.end){out.push(e);continue}
  const k=String(e.title||'').trim().toLowerCase().replace(/\s+/g,' ')+'|'+Date.parse(e.start)+'|'+Date.parse(e.end);
  if(seen.has(k)){const i=seen.get(k);if(out[i].calendar!==e.calendar&&shared(e)&&!shared(out[i]))out[i]=e;if(out[i].calendar!==e.calendar||out[i]===e)continue}
  seen.set(k,out.length);out.push(e);
 }
 return out;
}
function garminPool(extra){
 const all=[],seen=new Set();
 for(const c of [...(extra?[{events:extra}]:[]),...Object.values(S.sports.weeks||{}),...agendaDates().map(mergeSharedCalendar).filter(Boolean),{events:Object.values(S.garmin.made||{})}])
  for(const e of c.events||[]){const k=evKey(e);if(!seen.has(k)){seen.add(k);all.push(e)}}
 return dedupeEvents(all);
}
function garminMatch(acts,pool){
 const ev=(pool||garminPool()).filter(e=>!e.allDay&&e.status!=='cancelled'&&e.response!=='declined'&&e.start&&e.end);
 const byAct={},byEvent={},used=new Set();
 const take=(a,e,own)=>{byAct[a.id]={e,own:!!own};byEvent[evKey(e)]=a;used.add(evKey(e))};
 for(const a of acts){const m=ev.find(e=>(e.description||'').includes(GARMIN_MARK(a.id)));if(m)take(a,m,true)}
 for(const a of [...acts].sort((x,y)=>x.start.localeCompare(y.start))){
  if(byAct[a.id])continue;
  const re=GARMIN_RE[a.kind],bre=GARMIN_BOOK[a.kind],s=Date.parse(a.start);
  const same=ev.filter(e=>!used.has(evKey(e))&&sportsDay(e.start)===a.date&&!GARMIN_SKIP.test(String(e.title||'').trim())&&!/\[myday-activity:garmin-/.test(e.description||''));
  const real=same.filter(e=>re.test(e.title)&&!(bre&&bre.test(e.title))),book=bre?same.filter(e=>bre.test(e.title)):[];
  const near=list=>list.filter(e=>s>=Date.parse(e.start)-90*6e4&&s<=Date.parse(e.end)+60*6e4).sort((x,y)=>Math.abs(Date.parse(x.start)-s)-Math.abs(Date.parse(y.start)-s))[0];
  const m=near(real)||(real.length===1?real[0]:null)||near(book);
  if(m)take(a,m,false);
 }
 return{byAct,byEvent};
}
let garminMemo=null;
function garminMatches(){
 const key=S.garmin.at+'|'+S.garmin.acts.length+'|'+Object.keys(S.garmin.made).length+'|'+Object.keys(S.sports.weeks).map(w=>w+':'+(S.sports.weeks[w].at||0)).join(',')+'|'+Object.keys(S.cache).length+'|'+Object.values(S.cache).reduce((n,c)=>n+(c.at||0),0);
 if(garminMemo?.key===key)return garminMemo.v;
 const v=S.garmin.acts.length?garminMatch(S.garmin.acts,garminPool()):{byAct:{},byEvent:{}};
 garminMemo={key,v};return v;
}
const garminForEvent=e=>garminMatches().byEvent[evKey(e)]||null;
function garminStatusHtml(){
 if(!connected())return '';
 if(S.garmin.error)return `<p class="muted swmeta">Garmin: ${esc(S.garmin.error)}${S.garmin.at?' Showing numbers from '+esc(new Date(S.garmin.at).toLocaleString())+'.':''}</p>`;
 return S.garmin.at?`<p class="muted swmeta">Garmin checked ${esc(new Date(S.garmin.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}))}. Runs not in the calendar are added at their real time.</p>`:'';
}
function garminUnmatched(date){
 const m=garminMatches();
 return S.garmin.acts.filter(a=>a.date===date&&!m.byAct[a.id]&&!S.garmin.tried[a.id]?.startsWith?.('canceled'));
}
async function garminSync(force){
 if(!connected()||garminBusy)return;
 if(!force&&Date.now()-S.garmin.at<5*60e3)return;
 garminBusy=true;
 try{
  const to=today(),from=addDays(to,-13);
  const r=await api(`/api/garmin/activities?from=${from}&to=${to}`);
  if(!Array.isArray(r.activities))throw Error('Garmin reply was incomplete.');
  S.garmin={...S.garmin,at:Date.now(),acts:r.activities,error:''};
  for(const k of Object.keys(S.garmin.made))if(k<addDays(to,-20)||false)delete S.garmin.made[k];
  // Decide about new entries only from a fresh, complete calendar read, so a manual entry can never be missed.
  let fresh=[],ok=true;
  for(const [a,b] of [[from,addDays(from,7)],[addDays(from,7),addDays(to,1)]]){
   const d=await api(`/api/calendar?from=${encodeURIComponent(parseYmd(a).toISOString())}&to=${encodeURIComponent(parseYmd(b).toISOString())}`);
   if(!Array.isArray(d.events)||d.errors?.length||d.events.length>=100){ok=false;break}
   fresh.push(...d.events);
  }
  if(ok){
   const pool=garminPool(fresh),m=garminMatch(S.garmin.acts,pool);
   const recent=addDays(to,-2);
   for(const a of S.garmin.acts){
    if(m.byAct[a.id]||a.kind!=='Run'||a.date<recent||S.garmin.tried[a.id]||a.durationS<300||(a.distanceM||0)<500||Date.parse(a.end)>Date.now())continue;
    try{
     const res=await post('/api/garmin/add',{activityId:a.id});
     if(res.canceled)S.garmin.tried[a.id]='canceled';
     else if(res.event){S.garmin.made[evKey(res.event)]=res.event;S.garmin.tried[a.id]='added'}
    }catch(e){S.garmin.error='A run could not be added to the calendar: '+e.message}
   }
  }
 }catch(e){S.garmin.error=e.message}
 finally{garminBusy=false;save();if(['sports','today'].includes(view))renderAfterRefresh()}
}
async function garminAddUnmatched(id){
 const a=S.garmin.acts.find(x=>x.id===id);if(!a)return;
 let title=a.kind==='Racket'?(confirm('Add as Padel? OK = Padel, Cancel = Tennis')?'Padel':'Tennis'):a.kind;
 try{const res=await post('/api/garmin/add',{activityId:id,title});if(res.event){S.garmin.made[evKey(res.event)]=res.event;S.garmin.tried[id]='added'}else if(res.canceled){S.garmin.tried[id]='canceled'}S.garmin.error=''}
 catch(e){S.garmin.error=e.message}
 save();render();loadSportsWeek();
}
function sportsRows(){
 const week=sportsWeek(),events=dedupeEvents(week?.events||[]),rows=[],used=new Set(),GM=garminMatches();
 for(const p of Object.values(S.sports.plans)){
  if(p.deleted)continue;
  const found=events.find(e=>(p.existingEvent?(e.id===p.event?.id):(e.description||'').includes(sportsMarker(p.id))));
  const date=found?sportsDay(found.start):p.confirmed?(p.actualDate||p.date):p.date;
  if(date<sportsDate||date>=addDays(sportsDate,7))continue;
  if(found)used.add(found.id||evKey(found));
  const ad=!!(found&&found.allDay); // an all-day calendar entry (e.g. a reminder) never proves a completed workout
  rows.push({date,garmin:found?GM.byEvent[evKey(found)]:null,title:p.title,kind:p.kind,status:p.kind==='Class'?(p.attended?'Done':p.uncertain?'Check calendar':found||p.calendarPlaced?'Planned · in calendar':'Planned'):ad?'Planned · in calendar':found||p.confirmed?(p.existingEvent&&['Tennis','Padel'].includes(p.kind)&&!/\b(Resultado|Result|Score):\s*\S/i.test(found?.description||'')?'Done · result pending':'Done'):p.uncertain?'Check calendar':p.canceled?'Canceled / plan kept':'Planned',p,event:found||p.event,time:found?(found.allDay?'All day':timeStr(found.start)):p.confirmed&&p.event?.start?timeStr(p.event.start):p.time||''});
 }
 for(const e of events){
  if(e.status==='cancelled'||e.response==='declined'||used.has(e.id||evKey(e)))continue;
  const gm0=GM.byEvent[evKey(e)];const kind=sportOf(e)||(gm0?{Run:'Run',Golf:'Golf',Racket:/padel|pádel|PTG/i.test(e.title)?'Padel':'Tennis'}[gm0.kind]:'');if(!kind)continue;
  // User rule: gym/run entries confirm done on add. Match time alone never proves played.
  const gm=GM.byEvent[evKey(e)];const result=!e.allDay&&kind!=='Class'&&(!!gm||['Gym','Run','Walk'].includes(kind)||/\b(Resultado|Result|Score):\s*\S/i.test(e.description||'')||/\[(?:sports-source:gym\||myday-activity:)[^\]]+\]/.test(e.description||''));
  const date=sportsDay(e.start);if(date<sportsDate||date>=addDays(sportsDate,7))continue;
  rows.push({date,garmin:gm,title:e.title,kind,status:result?'Done':date<today()?'Confirm played':'Scheduled',event:e,time:e.allDay?'All day':timeStr(e.start)});
 }
 for(const a of S.garmin.acts){if(a.date<sportsDate||a.date>=addDays(sportsDate,7)||GM.byAct[a.id]||S.garmin.tried[a.id]==='canceled'||S.garmin.tried[a.id]==='added')continue;rows.push({date:a.date,garmin:a,garminAct:a,title:a.kind==='Racket'?'Tennis or padel (Garmin)':a.kind+' (Garmin)',kind:a.kind==='Racket'?'Tennis':a.kind,status:'Not in calendar',event:null,time:timeStr(a.start)})}
 return rows.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
}

// Only auto-owned chips are removed on cancellation or a changed activity date.
// Existing manual tags, text, mood and counters are never overwritten.
function sportsReviewTag(kind,title){
 if(kind!=='Golf')return kind;
 if(/\b(indoor|simulator|simulador)\b/i.test(title))return 'Golf Indoor';
 if(/\b18\b/.test(title))return 'Golf 18';if(/\b9\b/.test(title))return 'Golf 9';return 'Golf';
}
function sportsSyncReview(){
 const current=sportsDate,items=new Map(),wanted={};
 const put=(key,v,at)=>{if(!items.has(key)||items.get(key).at<at)items.set(key,{...v,at})};
 for(const [date,c] of Object.entries(S.cache||{}))for(const e of c.events||[]){const kind=sportOf(e);if(!kind)continue;
  const done=!e.allDay&&e.status!=='cancelled'&&e.response!=='declined'&&kind!=='Class'&&(!!garminForEvent(e)||['Gym','Run','Walk'].includes(kind)||/\b(Resultado|Result|Score):\s*\S/i.test(e.description||'')||/\[(?:sports-source:gym\||myday-activity:)[^\]]+\]/.test(e.description||''));
  put('event:'+(e.id||evKey(e)),{date:sportsDay(e.start),kind,title:e.title,done},c.at||0);
 }
 for(const [week,c] of Object.entries(S.sports.weeks||{})){for(const [key,v] of items)if(key.startsWith('event:')&&v.date>=week&&v.date<addDays(week,7)&&v.at<(c.at||0)&&!(c.events||[]).some(e=>'event:'+(e.id||evKey(e))===key))put(key,{...v,done:false},c.at||0);for(const e of c.events||[])if(e.status==='cancelled'||e.response==='declined')put('event:'+(e.id||evKey(e)),{date:sportsDay(e.start),kind:sportOf(e),title:e.title,done:false},c.at||0);sportsDate=week;for(const r of sportsRows()){if(r.garminAct)continue;put(r.p?'plan:'+r.p.id:'event:'+(r.event.id||evKey(r.event)),{date:r.date,kind:r.kind,title:r.title,done:r.status.startsWith('Done')},c.at||0)}}sportsDate=current;
 // Plans are authoritative even before a week has loaded, and suppress old event copies.
 // A plan linked to an all-day calendar entry (e.g. a daily reminder) never counts as done.
 const planEvents=[];for(const c of Object.values(S.cache||{}))planEvents.push(...(c.events||[]));for(const c of Object.values(S.sports.weeks||{}))planEvents.push(...(c.events||[]));
 const planAllDay=p=>{const e=p.existingEvent?planEvents.find(e=>e.id===p.event?.id):planEvents.find(e=>(e.description||'').includes(sportsMarker(p.id)));return!!(e&&e.allDay)};
 for(const p of Object.values(S.sports.plans||{})){
  if(p.event?.id)items.delete('event:'+p.event.id);
  const done=!p.deleted&&!planAllDay(p)&&(p.kind==='Class'?!!p.attended:!!p.confirmed&&!p.uncertain&&!p.canceled);
  const date=p.actualDate||p.date;
  items.set('plan:'+p.id,{date,kind:p.kind,title:p.title,done});
 }
 for(const v of items.values())if(v.done&&/^\d{4}-\d{2}-\d{2}$/.test(v.date)){const tag=sportsReviewTag(v.kind,v.title||'');if(SPORT_TAGS.includes(tag))(wanted[v.date]||(wanted[v.date]=new Set())).add(tag)}
 let changed=false;
 for(const date of new Set([...Object.keys(wanted),...Object.keys(S.reviews)])){
  const existing=S.reviews[date],r=existing||{},prev=r.sportsAutoTags||[],tags=r.tags||[],need=[...(wanted[date]||[])];
  const manual=tags.filter(t=>!prev.includes(t)),owned=need.filter(t=>!manual.includes(t)),next=[...new Set([...manual,...need])];
  if(JSON.stringify(tags)!==JSON.stringify(next)||JSON.stringify(prev)!==JSON.stringify(owned)){
   S.reviews[date]={...r,tags:next,sportsAutoTags:owned,updatedAt:Date.now()};changed=true;
  }
 }
 if(changed)save();
}

function sportsHtml(){
 const week=sportsWeek(),rows=sportsRows(),plans=rows.filter(r=>!r.status.startsWith('Done')).length,done=rows.filter(r=>r.status.startsWith('Done')).length;
 return `<style>
 .swday.swempty{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;min-height:0}.swday.swempty h3{margin:0;font-size:14px}.swday.swempty .swmeta{margin:0;font-size:13px}
 .swpage .swheader{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 0 16px}.swpage h1{font-size:24px;line-height:1.2;margin:0;font-weight:650;letter-spacing:-.5px}.swpage .swheader .btn{min-height:40px;padding:8px 12px;font-size:12px;border-radius:12px;flex:none}.swpage .swperiod{display:grid;grid-template-columns:40px 1fr 40px;align-items:center;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:4px}.swpage .swperiod .btn{border:0;background:transparent;min-width:0;min-height:40px;padding:6px;font-size:22px}.swpage .swperiod .swperiodlabel{font-size:13px;font-weight:600;line-height:1.5;text-align:center}.swpage .swperiod .swperiodlabel small{display:block;font-size:11px;color:var(--muted);font-weight:400}.swpage .swsummary{display:flex;gap:8px;align-items:center;justify-content:space-between;margin:12px 0;color:var(--muted);font-size:12px}.swpage .swsummary b{color:var(--ink);font-weight:600}.swpage .swsummary .btn{flex:none;min-width:0;min-height:36px;padding:7px 10px;font-size:12px;border-radius:10px}.swpage .swadd{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 12px}.swpage .swadd .btn{min-height:42px;padding:9px 10px;font-size:13px;border-radius:12px}.swpage .swchecked{font-size:11px;margin:0 2px 14px}.swpage .swday{margin-bottom:12px;padding:12px 14px;border-radius:16px}.swpage .swday h3{font-size:13px;line-height:1.5;margin:0 0 8px;font-weight:600}.swpage .swtoday h3{color:var(--ink)}.swpage .swactivity{padding:12px 0}.swpage .swactivity:last-child{padding-bottom:0}.swpage .swline{gap:8px;align-items:start;flex-wrap:wrap}.swpage .swline b{font-size:14px;line-height:1.4;flex:1 1 165px;font-weight:600}.swpage .swstate{font-size:10px;line-height:1.5;max-width:100%;white-space:normal;border:0;background:var(--soft);padding:3px 7px;border-radius:7px}.swpage .swdone{color:var(--good)}.swpage .swmeta{font-size:12px;line-height:1.5;margin-top:4px}.swpage .swbuttons{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.swpage .swbuttons .btn{min-height:36px;padding:7px 9px;font-size:11px;border-radius:9px;background:transparent;flex:none}.swpage .swday>p{margin:4px 0}.swpage .swtools{margin-top:18px}.swpage .swtools .row{gap:8px}.swpage .swtools .btn{min-height:40px;padding:8px 10px;font-size:12px}.swpage .swtools>.card{margin-bottom:12px}
 </style><div class="swpage"><header class="swheader"><h1>Sports week</h1><button class="btn" data-sw="refresh" ${sportsBusy?'disabled':''}>${sportsBusy?'Updating…':'Refresh'}</button></header>
 <div class="swperiod"><button class="btn" data-sw="prev" aria-label="Previous week">‹</button><div class="swperiodlabel">${shortDate(sportsDate)} - ${shortDate(addDays(sportsDate,6))}<small>Your plans and completed activities</small></div><button class="btn" data-sw="next" aria-label="Next week">›</button></div>
 <div class="swsummary"><span><b>${done}</b> done &nbsp;·&nbsp; <b>${plans}</b> planned / to confirm</span><button class="btn" data-sw="today">This week</button></div>
 <div class="swadd"><button class="btn day" data-sw="new">+ Plan / activity</button><button class="btn" data-sw="new-class">+ Class</button></div>
 ${sportsError?`<div class="errbox">${esc(sportsError)} ${!connected()?'<button class="btn" data-act="goto-settings">Settings</button>':''}</div>`:''}
 <p class="muted swchecked">${week?'Calendar checked '+new Date(week.at).toLocaleString():'Calendar not loaded for this week.'} ${week&&Date.now()-week.at>3600000?'Saved copy, refresh to check changes.':''}</p>${garminStatusHtml()}
 ${Array.from({length:7},(_,i)=>addDays(sportsDate,i)).map(date=>{const list=rows.filter(r=>r.date===date);return `<section class="card swday ${date===today()?'swtoday':''} ${list.length?'':'swempty'}"><h3>${esc(dayLabel(date))}</h3>${list.map(r=>`<div class="swactivity"><div class="swline"><b>${esc(r.title)}</b><span class="swstate ${r.status.startsWith('Done')?'swdone':''}">${esc(r.status)}</span></div><div class="muted swmeta">${esc(r.kind)}${r.time?' · '+esc(r.time):''}${r.p?.target?' · '+esc(r.p.target):''}${r.p?.series?' · '+esc(r.p.series):''}</div>${r.garmin?`<div class="muted swmeta">⌚ ${esc(garminLine(r.garmin))}</div>`:''}<div class="row swbuttons">${r.p?`<button class="btn" data-sw="edit" data-id="${esc(r.p.id)}">${r.p.kind==='Class'?'Class details / attendance':r.p.confirmed?'Details':'Edit / add to calendar'}</button>${r.p.kind==='Gym'&&!r.p.existingEvent?`<a class="btn" href="${GYM_URL+'?mydayActivity='+encodeURIComponent(r.p.id)}" target="_blank" rel="noopener">Open Gym</a>`:''}`:r.garminAct?`<button class="btn" data-sw="garmin-add" data-id="${esc(r.garminAct.id)}">Add to calendar</button>`:`<button class="btn" data-sw="confirm-event" data-id="${esc(r.event.id||evKey(r.event))}">${r.status.startsWith('Done')?'Result / details':r.status==='Confirm played'?(r.kind==='Tennis'||r.kind==='Padel'?'Played / result pending':'Confirm completed'):'Details'}</button>`}${r.event?.link?`<a class="btn" href="${esc(r.event.link)}" target="_blank" rel="noopener">Calendar</a>`:''}</div></div>`).join('')||'<span class="muted swmeta">Nothing planned</span>'}</section>`}).join('')}
 <div class="swtools"><div class="card"><h3>Metropolitan Abascal classes</h3><a class="btn" href="https://clubmetropolitan.com/club/madrid/abascal/" target="_blank" rel="noopener">Open live timetable</a><p class="muted swmeta">Opens Metropolitan's website separately. No automatic import or booking. Tell your assistant the sessions you want, or use + Class to enter a plan. Putting a class in Calendar keeps it planned until you confirm attendance.</p></div><details class="swsetup" style="border:1px solid var(--line);border-radius:14px;margin:12px 0;padding:0 12px"><summary style="padding:14px 4px;font-weight:600;cursor:pointer">Setup &amp; help</summary><p id="sportsGymHandoff" class="muted swmeta">${esc(sessionStorage.getItem('myday.gym.handoff')||'')}</p><div class="row"><button class="btn" data-sw="connect-gym">Connect Gym calendar</button><button class="btn" data-sw="connect-golf">Connect Golf calendar</button><button class="btn" data-sw="import">Import training plan (CSV)</button></div><p class="muted swmeta">Gym and run plans stay here until you add them to your calendar. Adding confirms done, even before starting; cancel the calendar entry if you do not do it, then refresh here. Missing or moved entries are flagged for checking. Scheduled matches stay separate until a result or your played confirmation. Connect Gym once on this device for future saved workouts. Connect Golf once for future saved rounds. Past rounds are not backfilled; date/time mismatches and possible duplicate entries wait for your review. No pain tracking or extra scores.</p></details></div></div>`;
}
function sportsPlanForm(id){
 if(id&&S.sports.plans[id]?.kind==='Class')return sportsClassForm(id);
 const p=id?S.sports.plans[id]:null,date=p?.date||today(),confirmed=!!p?.confirmed;
 openSheet(`<h2>${p?'Activity':'Plan / activity'}</h2>${confirmed?'<p class="muted">Confirmed done by your calendar add. To undo, cancel that calendar entry and refresh this week. The plan will stay.</p>':''}
 <label>Sport</label><select class="field" id="swKind">${sportsKinds.map(k=>`<option ${k===(p?.kind||'Gym')?'selected':''}>${k}</option>`).join('')}</select>
 <label>Session</label><input class="field" id="swTitle" maxlength="150" value="${esc(p?.title||'')}" placeholder="e.g. Easy run or Upper body">
 <label>Day</label><input class="field" type="date" id="swDate" value="${esc(date)}">
 <label>Time (optional for a rough plan)</label><input class="field" type="time" id="swTime" value="${esc(p?.time||'')}">
 <label>Target (optional)</label><input class="field" id="swTarget" maxlength="200" value="${esc(p?.target||'')}" placeholder="Distance, duration or your plan's instructions">
 <div class="row" style="margin-top:16px"><button class="btn" id="swSave" ${confirmed?'disabled':''}>Save plan</button>${!confirmed?'<button class="btn day" id="swCalendar">Add to calendar = done</button>':''}${p&&!confirmed?'<button class="btn" id="swRemove">Remove plan</button>':''}<button class="btn" id="swClose">Close</button></div>${p?.uncertain?'<p class="errbox">The calendar link needs checking. The event may have moved, been removed, or the last add may not have finished. Open Calendar before adding again.</p><button class="btn" id="swResetLink">I checked: no calendar entry remains</button>':''}`);
 $('swClose').onclick=closeSheet;
 if($('swResetLink'))$('swResetLink').onclick=()=>{if(confirm('Confirm you checked Calendar and this activity is not there, including other days?')){p.uncertain=false;p.confirmed=false;p.canceled=false;p.event=null;p.updatedAt=Date.now();save();closeSheet();render()}};
 const collect=()=>{const kind=$('swKind').value,title=$('swTitle').value.trim()||kind,d=$('swDate').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(d))throw Error('Pick a day.');return {...p,id:p?.id||sportId(),kind,title,date:d,time:$('swTime').value,target:$('swTarget').value.trim(),updatedAt:Date.now()}};
 $('swSave').onclick=()=>{try{const n=collect();S.sports.plans[n.id]=n;save();closeSheet();sportsDate=weekStart(n.date);render()}catch(e){toast(e.message)}};
 if($('swRemove'))$('swRemove').onclick=()=>{if(confirm('Remove this plan?')){S.sports.plans[id]={...p,deleted:true,updatedAt:Date.now()};save();closeSheet();render()}};
 if($('swCalendar'))$('swCalendar').onclick=()=>{try{const n=collect();S.sports.plans[n.id]=n;save();sportsCalendarForm(n)}catch(e){toast(e.message)}};
}
function sportsWall(date,time){
 const parts=(date+'T'+time).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);if(!parts)return new Date(NaN);
 const a=parts.slice(1).map(Number),wall=Date.UTC(a[0],a[1]-1,a[2],a[3],a[4]);let guess=wall;
 const f=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 for(let i=0;i<3;i++){const v=Object.fromEntries(f.formatToParts(new Date(guess)).map(x=>[x.type,x.value]));guess+=wall-Date.UTC(+v.year,+v.month-1,+v.day,+v.hour,+v.minute);}
 const v=Object.fromEntries(f.formatToParts(new Date(guess)).map(x=>[x.type,x.value]));if(v.year!==parts[1]||v.month!==parts[2]||v.day!==parts[3]||v.hour!==parts[4]||v.minute!==parts[5])return new Date(NaN);return new Date(guess);
}
function sportsCalendarForm(p){
 if(!connected())return toast('Connect Google in Settings first. Your plan is saved.');
 if(p.uncertain)return toast('Check the linked entry in Calendar before adding again.');
 openSheet(`<h2>Add ${esc(p.kind)} = done</h2><p class="muted">This is your completion confirmation on your main Google Calendar, even if you add it before starting. Cancel the calendar entry if you do not do it. No guests or invitations.</p>
 <label>Actual day</label><input class="field" id="swActual" type="date" value="${esc(p.date)}"><label>Start (Madrid time)</label><input class="field" id="swStart" type="time" value="${esc(p.time||'09:00')}"><label>End</label><input class="field" id="swEnd" type="time" value="${p.time?hm(Number(p.time.slice(0,2))*60+Number(p.time.slice(3))+60):'10:00'}">
 <div class="row" style="margin-top:16px"><button class="btn day" id="swCommit">Add to calendar and confirm done</button><button class="btn" id="swCancel">Back</button></div>`);
 $('swCancel').onclick=()=>sportsPlanForm(p.id);
 $('swCommit').onclick=async()=>{
  const date=$('swActual').value,start=sportsWall(date,$('swStart').value),end=sportsWall(date,$('swEnd').value);
  if(!date||isNaN(start)||isNaN(end)||end<=start)return toast('Choose a valid day and end after start.');
  $('swCommit').disabled=true;
  p.actualDate=date;p.uncertain=true;p.updatedAt=Date.now();save();
  try{
   const added=await post('/api/calendar/add',{title:p.kind+' · '+p.title,start:start.toISOString(),end:end.toISOString(),timeZone:'Europe/Madrid',calendarId:'primary',guests:[],meet:false,description:'Completed activity confirmed by calendar add.\n'+sportsMarker(p.id)});
   p.confirmed=true;p.uncertain=false;p.canceled=false;p.event={id:added.event?.id,uid:added.event?.uid,start:added.event?.start||start.toISOString(),link:added.event?.link};p.updatedAt=Date.now();save();closeSheet();sportsDate=weekStart(date);toast('Added to calendar · confirmed done');await loadSportsWeek();
  }catch(e){closeSheet();sportsDate=weekStart(date);sportsError='Could not confirm the add: '+e.message+'. Refresh before retrying so no duplicate is created.';render()}
 };
}
function sportsEventForm(id){
 const e=(sportsWeek()?.events||[]).find(e=>(e.id||evKey(e))===id);if(!e)return;
 const key='event:'+id,p=S.sports.plans[key],date=sportsDay(e.start),kind=sportOf(e),match=['Tennis','Padel'].includes(kind);
 openSheet(`<h2>${esc(e.title)}</h2><p>${esc(shortDate(date))} · ${esc(timeStr(e.start))}</p><p class="muted">${esc(e.description||'No result in this event yet.')}</p><p class="muted">Scheduled time alone does not mean played. If you played, confirm here without making another calendar entry. Official results should update the original event.</p><div class="row"><button class="btn day" id="swPlayed">${match?'Played · result pending':'Confirm completed'}</button>${p?'<button class="btn" id="swUnplayed">Undo played confirmation</button>':''}<button class="btn" id="swDone">Close</button></div>`);
 $('swDone').onclick=closeSheet;
 $('swPlayed').onclick=()=>{if(kind==='Class'&&Date.parse(e.end||e.start)>Date.now())return toast('Confirm attendance only after the class has finished.');S.sports.plans[key]={id:key,title:e.title,kind,date,actualDate:date,confirmed:true,attended:kind==='Class',calendarPlaced:kind==='Class',time:kind==='Class'?sportsClassTime(e.start):timeStr(e.start),endTime:kind==='Class'?sportsClassTime(e.end):timeStr(e.end),event:{id:e.id,uid:e.uid,start:e.start,link:e.link},existingEvent:true,updatedAt:Date.now()};save();closeSheet();render()};
 if($('swUnplayed'))$('swUnplayed').onclick=()=>{S.sports.plans[key]={...p,deleted:true,updatedAt:Date.now()};save();closeSheet();render()};
}

function sportsClassForm(id){
 const p=id?S.sports.plans[id]:null,locked=!!(p?.calendarPlaced||p?.uncertain||p?.attended);
 openSheet(`<h2>Metropolitan class</h2><p class="muted">A private plan, not a reservation. Book on Metropolitan's website/app yourself. Classes are done only after you confirm attendance. Times are Madrid time.</p>
 <label>Class name</label><input class="field" id="clName" maxlength="150" value="${esc(p?.title||'')}" ${locked?'disabled':''}>
 <label>Day</label><input class="field" type="date" id="clDate" value="${esc(p?.date||today())}" ${locked?'disabled':''}>
 <label>Start</label><input class="field" type="time" id="clStart" value="${esc(p?.time||'')}" ${locked?'disabled':''}>
 <label>End</label><input class="field" type="time" id="clEnd" value="${esc(p?.endTime||'')}" ${locked?'disabled':''}>
 <p class="muted">Metropolitan Abascal · no guests or invitations. Existing calendar entries must be changed in Calendar, not copied here.</p>
 <div class="row" style="flex-wrap:wrap">${!locked?'<button class="btn" id="clSave">Save planned class</button><button class="btn day" id="clCal">Add to calendar · still planned</button>':''}${p&&!p.attended?'<button class="btn" id="clAttended">I attended this class</button>':''}${p?.attended?'<button class="btn" id="clUndo">Undo attendance</button>':''}${p?.event?.link?`<a class="btn" target="_blank" rel="noopener" href="${esc(p.event.link)}">Open Calendar</a>`:''}<button class="btn" id="clClose">Close</button></div>
 ${p?.uncertain?'<p class="errbox">The calendar add or link is uncertain. Check Calendar before adding anything again. Your plan is kept.</p>':''}
 ${p&&!p.calendarPlaced&&!p.uncertain?'<button class="btn" id="clRemove">Remove private plan</button>':''}`);
 $('clClose').onclick=closeSheet;
 const collect=()=>{const title=$('clName').value.trim(),date=$('clDate').value,time=$('clStart').value,endTime=$('clEnd').value;if(!title)throw Error('Enter the class name.');const start=sportsWall(date,time),end=sportsWall(date,endTime);if(isNaN(start)||isNaN(end)||end<=start)throw Error('Enter a valid day and an end after the start.');return{...p,id:p?.id||sportId(),kind:'Class',title,date,time,endTime,updatedAt:Date.now()}};
 const store=n=>{S.sports.plans[n.id]=n;save();sportsDate=weekStart(n.date);closeSheet();render();return n};
 if($('clSave'))$('clSave').onclick=()=>{try{store(collect())}catch(e){toast(e.message)}};
 if($('clCal'))$('clCal').onclick=async()=>{
  let n;try{n=collect()}catch(e){return toast(e.message)}
  if(!connected()){store(n);return toast('Plan saved. Connect Google in MyDay Settings before adding to Calendar.')}
  if(!confirm('Add this planned class to your main Google Calendar at Metropolitan Abascal? This does not book a place or confirm attendance.'))return;
  $('clCal').disabled=true;n.uncertain=true;n.actualDate=n.date;S.sports.plans[n.id]=n;save();
  try{const r=await post('/api/calendar/add',{title:'Class · '+n.title,start:sportsWall(n.date,n.time).toISOString(),end:sportsWall(n.date,n.endTime).toISOString(),timeZone:'Europe/Madrid',calendarId:'primary',guests:[],meet:false,location:'Metropolitan Abascal',description:'Planned class only. Booking and attendance are not confirmed.\n'+sportsMarker(n.id)});if(!r.event?.id)throw Error('Calendar did not return an event ID');n.event=r.event;n.calendarPlaced=true;n.uncertain=false;store(n);toast('Class in Calendar · still planned');await loadSportsWeek();}catch(e){store(n);sportsError='Class calendar add is uncertain: '+e.message+'. Check Calendar before retrying.';render()}
 };
 if($('clAttended'))$('clAttended').onclick=()=>{const end=sportsWall(p.date,p.endTime);if(isNaN(end)||end>Date.now())return toast('Confirm attendance only after the class has finished.');if(confirm('Confirm you actually attended this class?'))store({...p,attended:true,updatedAt:Date.now()})};
 if($('clUndo'))$('clUndo').onclick=()=>store({...p,attended:false,updatedAt:Date.now()});
 if($('clRemove'))$('clRemove').onclick=()=>{if(confirm('Remove this private class plan?'))store({...p,deleted:true,updatedAt:Date.now()})};
}

function sportsImport(){
 openSheet(`<h2>Import a training plan</h2><p class="muted">CSV with columns date,sport,title,target,time. Date is YYYY-MM-DD; sport is Gym or Run. This imports rough plans only, never calendar entries or completed activities. Use a plan you have chosen; no training prescription is generated here.</p><input id="swFile" type="file" accept=".csv,text/csv"><div id="swImportPreview"></div><button class="btn" id="swImportClose">Close</button>`);
 $('swImportClose').onclick=closeSheet;
 $('swFile').onchange=async()=>{
 try{
  const f=$('swFile').files[0];if(!f)return;if(f.size>300000)throw Error('Use a CSV smaller than 300 KB.');
  const lines=(await f.text()).replace(/^\uFEFF/,'').trim().split(/\r?\n/);if(lines.length>501)throw Error('Up to 500 sessions per import.');
  const parse=line=>{const a=[];let v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(q&&line[i+1]==='"'){v+='"';i++}else q=!q}else if(c===','&&!q){a.push(v.trim());v=''}else v+=c}if(q)throw Error('Unclosed CSV quote. Use one session per line.');a.push(v.trim());return a};
  const h=parse(lines.shift()).map(x=>x.toLowerCase());if(!['date','sport','title'].every(x=>h.includes(x)))throw Error('Required columns: date,sport,title.');
  const entries=lines.filter(Boolean).map((line,i)=>{const a=parse(line),get=k=>a[h.indexOf(k)]||'',date=get('date'),kind=get('sport'),title=get('title');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||ymd(parseYmd(date))!==date||!['Gym','Run'].includes(kind)||!title||title.length>150||get('target').length>200||get('time')&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(get('time')))throw Error('Check row '+(i+2)+': valid date, Gym/Run, title and optional HH:MM time.');return {date,kind,title,target:get('target'),time:get('time')}});
  const unique=entries.filter(n=>!Object.values(S.sports.plans).some(p=>!p.deleted&&p.date===n.date&&p.kind===n.kind&&p.title===n.title));
  $('swImportPreview').innerHTML=`<p>${entries.length} sessions, ${unique.length} new. No calendar changes.</p><ul>${unique.slice(0,8).map(p=>`<li>${esc(p.date+' · '+p.kind+' · '+p.title)}</li>`).join('')}</ul><label>Plan name (optional)</label><input class="field" id="swSeries" maxlength="100"><button class="btn day" id="swImportCommit">Import ${unique.length} rough plans</button>`;
  $('swImportCommit').onclick=()=>{const series=$('swSeries').value.trim();for(const n of unique){const id=sportId();S.sports.plans[id]={...n,id,series,updatedAt:Date.now()}}save();closeSheet();if(unique.length)sportsDate=weekStart(unique[0].date);render();toast('Training plan imported · no calendar entries made')};
 }catch(e){$('swImportPreview').textContent=e.message}
 };
}
let sportsGymPopup=null,sportsGymPairUntil=0,sportsGymSent=false;
function sportsGymStatus(text){sessionStorage.setItem('myday.gym.handoff',text);let el=$('sportsGymHandoff');if(!el){const b=document.querySelector('[data-sw="connect-gym"]');if(b){el=document.createElement('p');el.id='sportsGymHandoff';el.className='muted swmeta';b.parentElement.after(el)}}if(el)el.textContent=text;const day=$('dayGymHandoff');if(day)day.textContent=text;toast(text);}

async function sportsConnectGym(){
 if(!connected())return toast('Connect MyDay in Settings first.');
 if(baseUrl()!=='https://calorie-tracker.matthias-homan.workers.dev')return toast('Check the calendar Worker address in Settings.');
 if(sportsGymSent)return;sportsGymSent=true;
 sportsGymStatus('Preparing a secure Gym connection...');
 try{
  const r=await post('/api/gym/pair',{});
  if(typeof r.pair!=='string'||!r.pair.startsWith('pair2.'))throw Error('Connection service did not return a pairing link.');
  sportsGymStatus('Opening Gym. Its Calendar status will confirm the connection.');
  location.assign('https://gymmh.github.io/gym-app/#gymPair='+encodeURIComponent(r.pair));
 }catch(e){sportsGymSent=false;sportsGymStatus('Gym connection was not opened: '+e.message+'. Existing data has not changed.');}
}
let sportsGolfSent=false;
function sportsGolfStatus(text){let el=$('sportsGolfHandoff');if(!el){const b=document.querySelector('[data-sw=connect-golf]');if(b){el=document.createElement('p');el.id='sportsGolfHandoff';el.className='muted swmeta';b.parentElement.after(el)}}if(el)el.textContent=text;toast(text);}
async function sportsConnectGolf(){
 if(!connected())return toast('Connect MyDay in Settings first.');
 if(baseUrl()!=='https://calorie-tracker.matthias-homan.workers.dev')return toast('Check the calendar Worker address in Settings.');
 if(sportsGolfSent)return;sportsGolfSent=true;
 sportsGolfStatus('Preparing a secure Golf connection...');
 try{
  const r=await post('/api/golf/pair',{});
  if(typeof r.pair!=='string'||!r.pair.startsWith('pairg2.'))throw Error('Connection service did not return a pairing link.');
  sportsGolfStatus('Opening Golf. Its Calendar status will confirm the connection.');
  location.assign('https://golfcaddie-ai.github.io/golfcaddie-ai/#golfPair='+encodeURIComponent(r.pair));
 }catch(e){sportsGolfSent=false;sportsGolfStatus('Golf connection was not opened: '+e.message+'. Existing data has not changed.');}
}
window.addEventListener('pageshow',()=>{sportsGolfSent=false});
window.addEventListener('pageshow',()=>{sportsGymSent=false});
document.addEventListener('click',e=>{const b=e.target.closest('[data-sw]');if(!b)return;const a=b.dataset.sw;
 if(a==='prev'||a==='next'){sportsDate=addDays(sportsDate,a==='prev'?-7:7);render();loadSportsWeek()}
 else if(a==='today'){sportsDate=weekStart(today());render();loadSportsWeek()}
 else if(a==='connect-golf')sportsConnectGolf();else if(a==='connect-gym')sportsConnectGym();else if(a==='refresh'){loadSportsWeek();garminSync(true)}else if(a==='garmin-add')garminAddUnmatched(b.dataset.id);else if(a==='new')sportsPlanForm();else if(a==='new-class')sportsClassForm();else if(a==='edit')sportsPlanForm(b.dataset.id);else if(a==='confirm-event')sportsEventForm(b.dataset.id);else if(a==='import')sportsImport();
});

/* ---------- Worker access ---------- */
function baseUrl() { const b = (S.settings.baseUrl || '').trim().replace(/\/$/, ''); return /^https?:\/\//.test(b) ? b : null; }
async function api(path, opts = {}) {
  const base = baseUrl();
  if (base === null) throw new Error('Enter your Worker address in Settings first (it starts with https://).');
  const headers = { ...(opts.headers || {}), 'X-App-Key': S.settings.appKey };
  if (opts.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { ...opts, headers });
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) throw Object.assign(new Error((body && body.error) || `Server returned ${res.status}`), { httpStatus: res.status });
  return body;
}
const connected = () => !!(S.settings.appKey && baseUrl()) && !S.demo;
const post = (path, b) => api(path, { method: 'POST', body: JSON.stringify(b) });

// Calendar updates the Agenda as soon as its own request finishes. Tasks and Health cannot hold it up.
let dayLoadSerial=0;
async function loadDay(date) {
  if (!connected()) return;
  const serial=++dayLoadSerial;
  loading = true; if (view === 'today' || view === 'review') renderAfterRefresh();
  const current=()=>serial===dayLoadSerial;
  const update=()=>{ if(current()){save();renderAfterRefresh();} };
  const settle=async (path,apply)=>{
    let result;
    try { result={value:await api(path,{signal:AbortSignal.timeout(12000)})}; }
    catch(error){result={error};}
    if(current()){apply(result,Date.now());update();}
  };
  await Promise.allSettled([
    refreshAgenda(date), loadSharedSources(date).then(update),
    settle(`/api/tasks?date=${date}`, ({value,error},at)=>{
      if(value){const prev=S.tasks||{doneOn:{}};S.tasks={at,open:value.open,doneOn:{...prev.doneOn,[date]:value.doneOn}};}
      S.status.tasks={at,ok:!!value,message:error?.message||''};
    }),
    settle(`/api/days?from=${addDays(date,-1)}&to=${date}`, ({value,error},at)=>{
      if(value)mergeHealth(value);
      S.status.health={at,ok:!!value&&!value.errors?.length,message:error?.message||(value?.errors||[]).map(e=>`${e.type}: ${e.message}`).join('\n')};
    }),
  ]);
  if(current()){loading=false;update();garminSync(false);}
}
function mergeHealth(out) { for (const [d, v] of Object.entries(out.days || {})) S.health[d] = Object.assign(S.health[d] || {}, v); S.healthAt = Date.now(); }
/* Daily intake totals from the Calorie Tracker, via the separate scoped intake service
   (read-only key; aggregate totals only: kcal, macros, estimate flag). */
let intakeReadId = 0;
let intakeStatus = '';
function setIntakeStatus(text) {
  intakeStatus = text;
  const el = $('intakeStatus');
  if (el) el.textContent = text;
}
async function loadIntake(days = 30) {
  const id = ++intakeReadId;
  const base = (S.settings.intakeUrl || '').trim().replace(/\/$/, ''), key = S.settings.intakeKey;
  if (!/^https?:\/\//.test(base) || !key) {
    setIntakeStatus('Intake not set up. Save the service address and read key above.');
    return;
  }
  setIntakeStatus('Checking food intake…');
  try {
    const to = today(), r = await fetch(`${base}/api/intake?from=${addDays(to, -(days - 1))}&to=${to}`, {
      headers: { 'X-Intake-Key': key }, cache: 'no-store', signal: globalThis.AbortSignal?.timeout?.(12000),
    });
    if (id !== intakeReadId) return;
    if (r.status === 401 || r.status === 403) return setIntakeStatus('The intake service rejected the read key.');
    if (!r.ok) return setIntakeStatus(`The intake service returned an error (${r.status}).`);
    const body = await r.json().catch(() => null);
    if (id !== intakeReadId) return;
    if (!body?.intake || typeof body.intake !== 'object' || Array.isArray(body.intake)) {
      return setIntakeStatus('The intake service returned an unexpected response.');
    }
    S.intake = body.intake; S.intakeAt = Date.now(); save();
    const current = S.intake[today()];
    setIntakeStatus(current && !current.empty && typeof current.kcal === 'number'
      ? "Today's food totals loaded." : current?.empty
        ? 'Connected. Calorie Tracker reports no entries for today.' : 'Connected. No food totals received for today yet.');
    if (view !== 'settings') renderAfterRefresh();
  } catch {
    if (id === intakeReadId) setIntakeStatus('Could not reach the intake service. Try Refresh intake.');
  }
}
async function syncHealth(days) {
  if (!connected()) return;
  try { const to = today(); mergeHealth(await api(`/api/days?from=${addDays(to, -(days - 1))}&to=${to}`)); S.status.health = { at: Date.now(), ok: true, message: '' }; }
  catch (e) { S.status.health = { at: Date.now(), ok: false, message: e.message }; }
  save(); renderAfterRefresh();
}
async function loadInbox(force) {
  if (!connected() || (!force && view !== 'inbox')) return; // there is no Inbox tab any more: do not fetch mail nobody can see
  try { const r = await api('/api/mail/inbox'); S.inbox = { at: Date.now(), account: r.account, unread: r.unread, messages: r.messages }; S.status.mail = { at: Date.now(), ok: true, message: '' }; }
  catch (e) { S.status.mail = { at: Date.now(), ok: false, message: e.message }; }
  save(); renderAfterRefresh();
}

/* ---------- day shape ---------- */
function dayShape(events, date) {
  const timed = events.filter(e => !e.allDay);
  if (!timed.length) return null;
  const lo = parseYmd(date).getTime() + WORK_START * 36e5, hi = parseYmd(date).getTime() + WORK_END * 36e5;
  const iv = timed.filter(e => e.busy).map(e => [Math.max(lo, Date.parse(e.start)), Math.min(hi, Date.parse(e.end))]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const x of iv) { if (merged.length && x[0] <= merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], x[1]); else merged.push([...x]); }
  let best = null, cur = lo;
  for (const [a, b] of [...merged, [hi, hi]]) { if (a - cur > (best ? best[1] - best[0] : 0)) best = [cur, a]; cur = Math.max(cur, b); }
  const mins = timed.filter(e => e.busy).reduce((a, e) => a + (Date.parse(e.end) - Date.parse(e.start)) / 6e4, 0);
  return { count: timed.length, mins, free: best && best[1] - best[0] >= 30 * 6e4 ? best : null };
}

/* ---------- rendering ---------- */
const NAV = [['today', 'Day', '▦'], ['sports', 'Sports', '◷'], ['review', 'Review', '☺'], ['more', 'More', '≡']];
const LAYOUT_STYLES = `<style>
.layout-checkin{padding:0;overflow:hidden}.layout-checkin-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px 0;font-size:13px}.layout-checkin-top .muted{font-size:12px;margin-left:5px}.layout-log{border:0;background:none;padding:8px 0 8px 8px;font-size:13px;white-space:nowrap}.layout-checkin summary{list-style:none;display:flex;align-items:center;gap:9px;min-height:48px;padding:8px 12px;cursor:pointer;font-size:13px}.layout-checkin summary::-webkit-details-marker,.layout-review-details summary::-webkit-details-marker{display:none}.layout-checkin summary .muted{flex:1;min-width:0}.layout-checkin summary .layout-water{font-size:13px;flex:none;min-height:36px;padding:4px 6px;border:0;background:transparent}.layout-checkin[open] .layout-chevron,.layout-review-details[open] .layout-chevron{transform:rotate(180deg)}.layout-checkin-content{padding:0 12px 12px;border-top:1px solid var(--line)}.layout-checkin-content .rd{margin-top:10px}.layout-checkin-content .track{margin-top:10px}.layout-review-details{padding:0}.layout-review-details summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:48px;padding:12px 14px;font-size:14px}.layout-review-details summary span{font-size:12px;color:var(--muted);text-align:right}.layout-review-details .layout-details-body{padding:0 14px 14px}.layout-review-note{font-size:12px;margin:8px 3px 0}.layout-review-core .field{width:100%;min-width:0}.layout-review-core textarea{min-height:100px}.layout-more-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.layout-more-grid .menu{margin:0;min-width:0;align-items:flex-start;padding:12px;min-height:76px}.layout-more-grid .menu span{min-width:0;font-size:14px}.layout-more-grid .menu small{font-size:11px;line-height:1.4;margin-top:4px;overflow-wrap:anywhere}.layout-more h2{font-size:16px;margin:18px 2px 8px}.layout-more-group{padding:0 12px}.layout-more-group .menu{border:0;border-bottom:1px solid var(--line);border-radius:0;margin:0;padding:12px 2px;background:none}.layout-more-group .menu:last-child{border-bottom:0}.layout-more-group .menu i{display:none}.layout-more-group .menu span{font-size:14px}.layout-more-group .menu small{font-size:11px}.layout-top-settings{align-self:center;min-height:40px}.layout-review-core .saved{min-height:18px}

.nextup{padding:12px 14px}.nextup h3{margin:0 0 4px;font-size:15px}.nuw{display:flex;gap:12px;width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--line);padding:10px 0;min-height:48px}.nuw:first-of-type{border-top:0}.nut{flex:none;min-width:62px;white-space:nowrap;font-weight:650;font-size:14px}.nun{flex:1;min-width:0;font-size:15px;overflow-wrap:anywhere}.nun small{display:block;color:var(--muted);font-size:12px;margin-top:2px}
.showall{display:block;width:100%;background:none;border:0;color:var(--muted);font-size:14px;padding:10px 0;min-height:44px;text-align:left}
.task .chk{position:relative}.task .chk::after{content:'';position:absolute;inset:-8px}.wk .ar{min-width:40px;min-height:40px}.mini{min-height:36px}
.layout-more-grid .menu{gap:10px}.layout-more-grid .menu i{display:block;flex:none;width:24px;margin-top:1px;font-size:20px;line-height:1.1;font-style:normal;text-align:center}
.layout-checkin summary{flex-wrap:wrap;row-gap:8px}.layout-checkin summary .ckline{order:1}.layout-checkin summary .layout-chevron{order:2;min-width:32px;text-align:center}.layout-checkin summary .ckbtns{order:3;flex:0 0 100%;display:flex;gap:12px}.ckbtn{flex:1 1 0;min-width:0;min-height:48px;border:1px solid var(--line);background:var(--card);border-radius:12px;font-size:15px;font-weight:600;padding:8px 10px}.layout-checkin summary .layout-water.ckbtn{flex:1 1 0;min-height:48px;padding:8px 10px;border:1px solid var(--line);background:var(--card)}
.rdchk{padding:4px 12px 10px}.rdchk .muted{font-size:12px;margin:0 0 8px}.rdchk-btns{display:flex;gap:8px}.rdchk-btns .ckbtn{font-size:13px;min-height:44px;padding:6px 4px}.rdchk .field{margin-top:8px;width:100%;min-width:0}.rdchk.done{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 12px 2px}.rdchk.done .muted{margin:0;font-size:12px}
.sm{min-width:52px;height:48px}.drow{gap:12px;padding:6px 2px}.tick{min-height:48px}.tick input{width:26px;height:26px}.cnt .big{min-height:56px}
.chip.sup{min-height:48px;padding:10px 16px;font-size:15px}.chips:has(.sup){gap:10px}.microw{display:flex;align-items:center;justify-content:space-between;gap:8px}.microw .lbl2{margin:14px 2px 6px}.mic{min-height:44px;padding:8px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);font-size:14px;font-weight:600;margin-top:6px}.mic.rec{background:#c0392b;color:#fff;border-color:#c0392b;animation:micpulse 1.3s infinite}@keyframes micpulse{50%{opacity:.75}}.micstat:empty{display:none}.micstat{min-height:18px;font-size:13px;color:var(--muted);margin:4px 2px 0;overflow-wrap:anywhere}
.infoi{border:0;background:none;font-size:17px;min-width:44px;min-height:44px;color:var(--muted);padding:0}.infotxt{font-size:13px;margin:0 0 8px}.infotxt[hidden]{display:none}.lblrow{display:flex;align-items:center;gap:0}.lblrow+.infotxt{margin-top:-4px}
.fw{position:relative}.fw .field{padding-right:58px}.mic-in{position:absolute;right:6px;bottom:6px;width:46px;height:46px;min-height:0;padding:0;margin:0;border-radius:50%;font-size:19px}.fw.one .mic-in{top:50%;bottom:auto;transform:translateY(-50%)}
.tickgrid{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}
.supps{padding:0}.supps summary{list-style:none;display:flex;align-items:center;gap:10px;min-height:56px;padding:6px 14px;cursor:pointer}.supps summary::-webkit-details-marker{display:none}.suppt{flex:1;min-width:0}.supps .suppall{margin:0;min-height:44px;width:auto;padding:8px 14px;flex:none}.supps[open] .layout-chevron{transform:rotate(180deg)}.supps .suppbody{padding:0 14px 14px}
.setjump{margin:0 0 4px}.setjump .chip{min-height:40px}.setsec{padding:0;scroll-margin-top:8px}.setsec summary{list-style:none;display:flex;align-items:center;gap:10px;min-height:56px;padding:8px 14px;cursor:pointer}.setsec summary::-webkit-details-marker{display:none}.setsec summary b{flex:1;font-size:16px}.setsec summary .muted{font-size:13px;text-align:right}.setsec[open] summary .layout-chevron{transform:rotate(180deg)}.secbody{padding:0 14px 14px}
.sleepchart{margin-top:14px}.sleepchart svg{width:100%;height:auto;display:block}.sleepkey{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-top:4px}.sleepkey i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.qaprev{margin-top:12px;padding:12px 14px}.qaprev .seg{margin-bottom:10px}.qat{font-size:17px;font-weight:600;overflow-wrap:anywhere}.qaw{margin-top:4px;font-size:14px}
.lockbox{text-align:center;padding:30px 18px}.lockbox .big{font-size:38px}
</style>`;
let wakeCancelArmed = null; // the alarm whose Cancel was tapped once: a second tap within 5 s cancels it
let wakeOpen = false, suppOpen = false, trayAll = false, dayCheckOpen = false, reviewDetailsOpen = false;
let refreshRenderPending = false;
function renderAfterRefresh() {
  // A background redraw would remove the live field and dismiss the phone keyboard.
  const active = document.activeElement;
  const unsavedSettings = view === 'settings' && Object.entries({
    baseUrl: S.settings.baseUrl, appKey: S.settings.appKey, intakeUrl: S.settings.intakeUrl, intakeKey: S.settings.intakeKey,
    alarmT0: alarmTimes()[0], alarmT1: alarmTimes()[1], alarmT2: alarmTimes()[2],
    sbUrl: SharedBackup.url(), sbTok: SharedBackup.token(), sbHold: !!S.settings.backupHoldings
  }).some(([id, saved]) => {
    const field = $(id);
    return field && (field.type === 'checkbox' ? field.checked !== saved : field.value.trim() !== saved);
  });
  if (unsavedSettings || active?.matches('#gNew, #gEditField, #rdchkNote, #did, #win, #app .set input:not([type=file]), #app .set select')) {
    refreshRenderPending = true;
    return;
  }
  render();
}
function render() {
  refreshRenderPending = false;
  sportsSyncReview();
  const active = { history: 'more', settings: 'more', portfolio: 'more' }[view] || view, unread = S.inbox ? S.inbox.unread : 0;
  $('nav').innerHTML = NAV.map(([k, l, ic]) => `<button data-v="${k}" class="${active === k ? 'on' : ''}"><i>${ic}</i>${l}${k === 'inbox' && unread ? `<span class="nb">${unread > 99 ? '99+' : unread}</span>` : ''}</button>`).join('');
  $('nav').querySelectorAll('button').forEach(b => b.onclick = () => go(b.dataset.v));
  $('fabslot').innerHTML = view === 'today' ? '<button class="fab" data-act="fab" aria-label="Add">+</button>' : '';
  const app = $('app');
  if (mic.on && mic.key !== 'qa' && view !== 'review') micStop();
  const locked = viewLocked(view);
  app.innerHTML = LAYOUT_STYLES + (locked ? lockScreenHtml(view) : { today: dayHtml, inbox: inboxHtml, review: reviewHtml, more: moreHtml, history: historyHtml, settings: settingsHtml, portfolio: portfolioHtml, sports: sportsHtml }[view]());
  if (locked && lockTried !== view) { lockTried = view; setTimeout(lockUnlock, 50); } else if (!locked) lockTried = '';
  bind(app); bind($('fabslot'));
  if (slideDir && view === 'today') { app.classList.remove('slide-next', 'slide-prev'); void app.offsetWidth; app.classList.add('slide-' + slideDir); }
  slideDir = '';
  if (view === 'today' && viewDate === today() && !didScroll) {
    const n = document.querySelector('.now');
    if (n) { didScroll = true; window.scrollTo(0, Math.max(0, n.getBoundingClientRect().top + window.scrollY - 260)); }
  }
}
let slideDir = '';
function changeDay(delta) {
  viewDate = addDays(viewDate, delta); slideDir = delta > 0 ? 'next' : 'prev';
  render(); window.scrollTo(0, 0); loadDay(viewDate);
}
function go(v) {
  if (v === 'review' && view !== 'review') reviewDate = addDays(today(), -1); // each visit starts on the previous day; use › for today
  view = v; render(); window.scrollTo(0, 0);
  if (v === 'review') loadDay(reviewDate);
  if (v === 'today') loadDay(viewDate);
  if (v === 'inbox') loadInbox();
  if (v === 'sports') loadSportsWeek();
}
function pill(extra = '') {
  let p;
  if (S.demo) p = `<span class="pill">Demo data</span>`;
  else if (!connected()) p = `<button class="pill" data-act="goto-settings">Not connected</button>`;
  else if (loading) p = `<span class="pill">Updating…</span>`;
  else {
    const bad = ['cal', 'tasks', 'health', 'mail'].filter(k => S.status[k] && !S.status[k].ok);
    const at = Math.max(0, ...['cal', 'tasks'].map(k => (S.status[k] || {}).at || 0));
    p = bad.length ? `<button class="pill bad" data-act="goto-settings">${bad.length} problem${bad.length > 1 ? 's' : ''} · details</button>`
      : `<button class="pill" data-act="refresh">${at ? 'Updated ' + new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Refresh'}</button>`;
  }
  return `<span class="pills">${extra}${p}</span>`;
}

/* ----- day (timeline) ----- */
function weekHtml(date) {
  const mon = weekStart(date), t = today(), dow = parseYmd(date).getDay();
  const n = S.settings.weekDays === 5 && dow >= 1 && dow <= 5 ? 5 : 7; // a weekend day always shows the full week so it stays visible
  const days = Array.from({ length: n }, (_, i) => addDays(mon, i));
  return `<div class="wk"><button class="ar" data-act="wprev" aria-label="Previous week">‹</button>${days.map(d => `<button class="wd ${d === date ? 'on' : ''} ${d === t ? 'today' : ''}" data-day="${d}">${parseYmd(d).toLocaleDateString([], { weekday: 'narrow' })}<b>${parseYmd(d).getDate()}</b></button>`).join('')}<button class="ar" data-act="wnext" aria-label="Next week">›</button></div>`;
}

/* ----- mini month under the week strip ----- */
const mmCache = {}, mmPending = {}; let mmSel = null; // mmSel = { m: 'YYYY-MM', forDate } while you page months
(function () {
  const st = document.createElement('style');
  st.textContent = `.mm{border-bottom:1px solid var(--line);padding:0 0 6px;margin:-4px 0 10px}
  .mm .mh{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--muted);padding:0 2px}
  .mm .mh span{display:flex;align-items:center;gap:2px}
  .mm .mh button{border:0;background:none;color:var(--muted);font-size:16px;min-width:36px;min-height:32px;padding:0}
  .mm .mg{display:grid;grid-template-columns:repeat(7,1fr);text-align:center}
  .mm .mg i{font-style:normal;font-size:11px;color:var(--muted);padding:2px 0}
  .mm .md{position:relative;border:0;background:none;color:var(--ink);font-size:13px;height:34px;padding:0;display:flex;align-items:center;justify-content:center}
  .mm .md b{font-weight:400;min-width:26px;height:26px;line-height:26px;border-radius:13px}
  .mm .md.out{color:var(--muted);opacity:.45}
  .mm .md.today b{border:1px solid var(--muted)}
  .mm .md.on b{background:var(--acc);color:var(--onacc);font-weight:600;border-color:var(--acc)}
  .mm .md u{position:absolute;bottom:1px;left:50%;margin-left:-2px;width:4px;height:4px;border-radius:50%;background:var(--muted)}
  .legend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--muted);margin:0 2px 6px}
  .legend span{display:inline-flex;align-items:center;gap:5px}.legend i{width:8px;height:8px;border-radius:50%;display:inline-block}`;
  document.head.appendChild(st);
})();
function isoWeek(s) { const d = parseYmd(s); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const w1 = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7); }
function mmGrid(ym) { const first = ym + '-01', start = weekStart(first), last = ymd(new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0)), end = addDays(weekStart(last), 6); const days = []; for (let d = start; d <= end; d = addDays(d, 1)) days.push(d); return days; }
function mmDots(ym) {
  const dots = {}, add = e => { if (!e.allDay && !calHidden(e.calendar)) dots[ymd(new Date(e.start))] = 1; };
  for (const d of agendaDates()) (mergeSharedCalendar(d)?.events || []).forEach(add);
  const m = mmCache[ym]; if (m) m.events.forEach(add);
  return dots;
}
async function loadMonth(ym) {
  const days = mmGrid(ym), from = parseYmd(days[0]).toISOString(), to = parseYmd(addDays(days[days.length - 1], 1)).toISOString();
  try { const r = await api(`/api/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`); mmCache[ym] = { at: Date.now(), events: r.events || [] }; }
  catch { mmCache[ym] = { at: Date.now() - 5 * 6e4, events: [] }; mmPending[ym] = 0; return; } // try again in 5 minutes, without redrawing
  mmPending[ym] = 0; if (view === 'today') renderAfterRefresh();
}
function miniMonthHtml(date) {
  const ym = mmSel && mmSel.forDate === date ? mmSel.m : date.slice(0, 7), days = mmGrid(ym), t = today();
  const m = mmCache[ym];
  if (connected() && !mmPending[ym] && (!m || Date.now() - m.at > 10 * 6e4)) { mmPending[ym] = 1; setTimeout(() => loadMonth(ym), 0); }
  const dots = mmDots(ym);
  const title = parseYmd(ym + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  return `<div class="mm"><div class="mh"><span><button data-act="mprev" aria-label="Previous month">‹</button>${title}<button data-act="mnext" aria-label="Next month">›</button></span><span>week ${isoWeek(date)}</span></div>
    <div class="mg">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<i>${x}</i>`).join('')}${days.map(d => `<button class="md ${d.slice(0, 7) !== ym ? 'out' : ''} ${d === date ? 'on' : ''} ${d === t ? 'today' : ''}" data-day="${d}" aria-label="${esc(parseYmd(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))}"><b>${parseYmd(d).getDate()}</b>${dots[d] ? '<u></u>' : ''}</button>`).join('')}</div></div>`;
}
/* ----- calendar colours ----- */
const CAL_PALETTE = ['#60a5fa', '#fb923c', '#4ade80', '#c084fc', '#f472b6', '#facc15', '#2dd4bf', '#f87171'];
const calHidden = name => !!(name && (S.settings.hiddenCals || []).includes(name));
const calNames = () => { const s = [], add = n => { if (n && !s.includes(n)) s.push(n); }; (S.settings.hiddenCals || []).forEach(add); for (const c of [...Object.values(S.cache),...Object.values(S.sharedCalendar||{})]) (c.calendars || []).forEach(add); return s; };
const evWritableCals = () => { for (const c of Object.values(S.cache)) { if (Array.isArray(c.calendarList) && c.calendarList.length) { const w = c.calendarList.filter(x => x && x.id && x.id !== SHARED_CALENDAR_ID && !x.readOnly && (x.accessRole === 'owner' || x.accessRole === 'writer')); if (w.length) return w; } } return []; };
function calColor(name) {
  const m = S.settings.calColors || (S.settings.calColors = {});
  if (name===SHARED_CALENDAR_ID||agendaDates().some(d=>sharedMeta(S.cache[d])?.summary===name||sharedMeta(S.sharedCalendar?.[d])?.summary===name)) return CAL_PALETTE[0];
  if (!(name in m)) { m[name] = Object.keys(m).length % CAL_PALETTE.length; setTimeout(save, 0); }
  return CAL_PALETTE[m[name]];
}
function calLegendHtml(c) {
  const names = (c && c.calendars || []).filter(n => n && !calHidden(n)); if (names.length < 2) return '';
  return `<div class="legend">${names.map(n => `<span><i style="background:${calColor(n)}"></i>${esc(n)}</span>`).join('')}</div>`;
}
function healthLine(d, withTiles = true) {
  const h = S.health[d] || {}, ik = (S.intake || {})[d];
  const p = [h.sleepMinutes != null && `Slept ${dur(h.sleepMinutes)}`, h.restingHr != null && `resting ${Math.round(h.restingHr)} bpm`].filter(Boolean);
  const tiles = withTiles && (h.steps != null || h.caloriesOut != null || (ik && ik.kcal != null)) ? `<div class="vit num">${h.steps != null ? `<div><b>${fmt(h.steps)}</b><span>steps so far</span></div>` : ''}${h.caloriesOut != null ? `<div><b>${fmt(h.caloriesOut)}</b><span>kcal burned so far</span></div>` : ''}${ik && !ik.empty && ik.kcal != null ? `<div><b>${ik.hasEstimate ? '≈' : ''}${fmt(ik.kcal)}</b><span>${d === today() ? 'kcal eaten so far' : 'kcal eaten'}${ik.updatedAt ? ' · ' + new Date(ik.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</span></div>` : ''}</div>` : '';
  return tiles + (p.length ? `<p class="health">${p.join(' · ')}</p>` : '');
}
function bucketTasks(open, date) {
  const t = today(), soonEnd = addDays(date, 3), b = { overdue: [], onDay: [], timed: [], waiting: [], progress: [], soon: [], nodate: [], later: 0 };
  for (const x of open) {
    const d = dueDay(x);
    if (x.waiting) b.waiting.push(x);
    else if (d === date && hasTime(x)) b.timed.push(x);
    else if (d === date) b.onDay.push(x);
    else if (d && d < date && date === t) b.overdue.push(x);
    else if (x.status === 'In progress') b.progress.push(x);
    else if (d && d > date && d <= soonEnd) b.soon.push(x);
    else if (!d) b.nodate.push(x);
    else if (d > date) b.later++;
  }
  return b;
}
function taskRow(t, done) {
  const shared=isSharedTask(t), disabled=shared && (!sharedTaskEditable() || sharedPendingTasks.has(t.id));
  const color=shared?sharedTaskColor():'var(--task)';
  const d=dueDay(t), parent=shared && t.parent ? (S.sharedTasks?.open||[]).find(p=>p.upstreamId===t.parent) : null;
  const meta=[d && d!==viewDate?'due '+shortDate(d):'',...(t.types||[]),t.crm?'CRM':'',t.status==='In progress'?'in progress':'',shared&&t.parent?'Subtask'+(parent?' of '+parent.title:''):''].filter(Boolean).join(' · ');
  return `<div class="task ${done?'done':''}" style="border-left:3px solid ${color};padding-left:8px;${disabled?'opacity:.58;':''}"><button class="chk ${done?'on':''}" data-done="${esc(t.id)}" style="border-color:${color};color:${color}" aria-label="${done?'Mark not done':'Mark done'}" ${disabled?'disabled':''}>✓</button><button class="tt" data-task="${esc(t.id)}"><span class="tn">${esc(t.title)}</span><span class="sub"><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${color};margin-right:5px"></i>${t.listLabel?esc(t.listLabel):shared?'Shared · Google Tasks':'Personal · Notion'}</span>${meta?`<span class="sub">${esc(meta)}</span>`:''}</button></div>`;
}

const sharedExtras=()=>(S.sharedTasks&&S.sharedTasks.extras)||[];
const extraOpen=new Set();
function toggleExtra(el){if(el.open)extraOpen.add(el.dataset.lid);else extraOpen.delete(el.dataset.lid);}
function extraSections(){return sharedExtras().map(x=>{const n=x.open.length;return `<details class="extrasec" data-lid="${esc(x.list.id)}" ${extraOpen.has(x.list.id)?'open':''} ontoggle="toggleExtra(this)" style="margin-top:8px"><summary class="muted" style="font-size:14px;cursor:pointer">${esc(x.list.title)} · ${n} item${n===1?'':'s'}</summary>${x.error?`<div class="errbox">${esc(x.error)}</div>`:''}${x.open.slice().sort((a,b)=>a.title.localeCompare(b.title)).map(t=>taskRow({...t,listLabel:'Shared · '+x.list.title})).join('')}<button class="addrow" data-act="add-task-list" data-lid="${esc(x.list.id)}">+ Add to ${esc(x.list.title)}</button></details>`;}).join('');}
function trayHtml(date, b) {
  const st = S.status.tasks, T = combinedTasks();
  if (!T) return `<div class="card"><h3>To-dos</h3>${taskSourceState()}<p class="empty">${connected() ? (loading ? 'Loading your tasks…' : st && !st.ok ? esc(st.message) : 'Nothing loaded yet.') : 'Connect in Settings to see your Notion tasks.'}</p><button class="addrow" data-act="add-task">+ Add task</button></div>`;
  const grp = (label, list, cls = '', total = list.length) => list.length ? `<div class="grouphd ${cls}"><span>${label}</span><span>${total}</span></div>${list.map(t => taskRow(t)).join('')}` : '';
  // At most five rows at first; the rest is one tap away.
  let room = trayAll ? 1e9 : 5; const cap = list => { const part = list.slice(0, room); room -= part.length; return part; };
  const hiddenN = trayAll ? 0 : Math.max(0, b.overdue.length + b.onDay.length - 5);
  const overdueShow = cap(b.overdue), dueShow = cap(b.onDay);
  const top = b.overdue.length + b.onDay.length + b.timed.length, more = b.progress.length + b.soon.length + b.waiting.length + b.nodate.length;
  const done = date === today() ? (T.doneOn[today()] || []) : [];
  const open = S.settings.trayOpen !== false;
  return `<details class="card tray" id="tray" ${open ? 'open' : ''}><summary><span>To-dos · ${top}${b.timed.length ? ` <span class="muted" style="font-weight:400;font-size:13px">(${b.timed.length} on the timeline)</span>` : ''}</span><button class="mini" data-act="add-task">+ Add</button></summary>
    <div class="body">${taskSourceState()}
    ${grp('Overdue', overdueShow, 'bad', b.overdue.length)}${grp(date === today() ? 'Due today' : 'Due ' + dayLabel(date).toLowerCase(), dueShow, '', b.onDay.length)}${hiddenN ? `<button class="showall" data-act="tray-all">Show ${hiddenN} more ›</button>` : (trayAll && b.overdue.length + b.onDay.length > 5 ? '<button class="showall" data-act="tray-all">Show fewer</button>' : '')}
    ${top - b.timed.length ? '' : `<p class="empty">${b.timed.length ? 'Everything else is on the timeline below.' : 'Nothing due. Clear day.'}</p>`}
    ${more + done.length ? `<details style="margin-top:8px"><summary class="muted" style="font-size:14px;cursor:pointer">${more ? `${more} more: in progress, soon, waiting, no date` : ''}${more && done.length ? ' · ' : ''}${done.length ? `${done.length} done today` : ''}</summary>${grp('In progress', b.progress)}${grp('Next three days', b.soon)}${grp('Waiting on others', b.waiting)}${grp('No date', b.nodate)}${done.length ? `<div class="grouphd"><span>Done today</span><span>${done.length}</span></div>${done.map(t => taskRow(t, true)).join('')}` : ''}</details>` : ''}
    ${extraSections()}${st && !st.ok ? `<div class="errbox">Could not refresh: ${esc(st.message)}</div>` : ''}</div></details>`;
}
// Side-by-side lanes for overlapping items.
function layoutLanes(items) {
  const sorted = items.slice().sort((a, b) => a.s - b.s || b.e - a.e), clusters = [];
  let cur = null;
  for (const it of sorted) {
    if (!cur || it.s >= cur.end) { cur = { end: it.e, items: [], lanes: [] }; clusters.push(cur); }
    cur.end = Math.max(cur.end, it.e);
    let l = cur.lanes.findIndex(x => x <= it.s);
    if (l < 0) { l = cur.lanes.length; cur.lanes.push(it.e); } else cur.lanes[l] = it.e;
    it.lane = l; cur.items.push(it);
  }
  clusters.forEach(c => c.items.forEach(it => { it.n = c.lanes.length; }));
  return sorted;
}
function timelineHtml(date, timed, tasks, cal) {
  const multi = cal && (cal.calendars || []).length > 1;
  const isToday = date === today(), now = Date.now(), nowM = (now - parseYmd(date).getTime()) / 6e4;
  const items = [
    ...timed.map(ev => { const s = Math.max(0, minutesIn(date, ev.start)); return { ev, s, e: Math.max(s + 15, Math.min(1440, minutesIn(date, ev.end))) }; }),
    ...tasks.map(t => { const s = Math.max(0, minutesIn(date, t.due)); return { t, s, e: s + 30 }; }),
  ];
  let lo = 8, hi = 18;
  for (const i of items) { lo = Math.min(lo, Math.floor(i.s / 60)); hi = Math.max(hi, Math.ceil(i.e / 60)); }
  if (isToday) { lo = Math.min(lo, Math.floor(nowM / 60)); hi = Math.max(hi, Math.ceil(nowM / 60) + 1); }
  lo = Math.max(0, Math.min(lo, 23)); hi = Math.min(24, Math.max(hi, lo + 1));
  const y = m => (m - lo * 60) / 60 * HH, nextEv = isToday ? timed.find(e => Date.parse(e.end) > now) : null;
  let html = '';
  for (let h = lo; h <= hi; h++) html += `<div class="hl" style="top:${(h - lo) * HH}px"></div>${h < hi ? `<div class="hr" style="top:${(h - lo) * HH + 3}px">${String(h).padStart(2, '0')}:00</div>` : ''}`;
  for (const it of layoutLanes(items)) {
    const top = y(it.s), pos = `left:calc(${LW}px + (100% - ${LW}px) * ${it.lane} / ${it.n});width:calc((100% - ${LW}px) / ${it.n} - 4px);`;
    if (it.ev) {
      const e = it.ev, h = Math.max(24, y(it.e) - top - 2), tight = h < 40, past = isToday && Date.parse(e.end) <= now;
      const sub = tight ? '' : `<span>${timeStr(e.start)}–${timeStr(e.end)}${e.location ? ' · ' + esc(e.location.split('\n')[0]) : ''}${e.attendeeCount > 1 ? ` · ${e.attendeeCount} people` : ''}</span>`;
      html += `<button class="tev ${e.busy ? '' : 'n'} ${past ? 'past' : ''} ${nextEv === e ? 'next' : ''}" data-ev="${esc(evKey(e))}" style="top:${top}px;height:${h}px;${pos}${multi && e.calendar ? `border-left-color:${calColor(e.calendar)};` : ''}"><b>${esc(e.title)}${tight ? ' · ' + timeStr(e.start) : ''}</b>${sub}</button>`;
    } else {
      const t = it.t;
      html += `<div class="ttk" style="top:${top}px;height:30px;${pos}"><button class="chk" data-done="${t.id}" aria-label="Mark done">✓</button><button class="nm" data-task="${t.id}">${esc(t.title)} · ${hm(it.s)}</button></div>`;
    }
  }
  if (isToday) html += `<div class="now" style="top:${y(nowM)}px"></div>`;
  return `<div class="tl" data-start="${lo}" style="height:${(hi - lo) * HH}px">${html}</div>`;
}
function dayHtml() {
  const d = viewDate, isToday = d === today(), c = mergeSharedCalendar(d), ev = c ? c.events.filter(e => !calHidden(e.calendar)) : [], now = Date.now();
  const timed = ev.filter(e => !e.allDay), allDay = ev.filter(e => e.allDay), upcoming = isToday ? timed.find(e => Date.parse(e.end) > now) : null;
  const sub = !c || (agendaStatus(d)?.ok === false && !timed.length) ? (agendaBusy.has(d) ? 'Checking calendar…' : 'Calendar not confirmed') : isToday ? (upcoming ? (Date.parse(upcoming.start) <= now ? `Now: ${upcoming.title}` : `Next: ${upcoming.title} in ${untilStr(Date.parse(upcoming.start) - now)}`) : (timed.length ? 'Nothing more today' : 'No meetings today'))
    : (timed.length ? `${timed.length} meeting${timed.length > 1 ? 's' : ''}` : 'No meetings');
  const b = bucketTasks(combinedTasks()?.open || [], d), sh = c ? dayShape(ev, d) : null;
  const y = addDays(today(), -1), needReview = isToday && !(S.reviews[y] && (S.reviews[y].mood || S.reviews[y].did)) && new Date().getHours() < 14;
  const calMsg = !c ? `<p class="empty">${connected() ? (agendaBusy.has(d) ? 'Loading your calendar…' : 'Calendar not loaded.') : 'Connect Google in Settings to see your meetings.'}</p>` : '';
  return `<div class="hd"><div><h1>${parseYmd(d).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</h1><div class="mu">${esc(sub)}</div></div>${pill(isToday ? '' : '<button class="pill" data-act="today">Today</button>')}</div>
    ${weekHtml(d)}${miniMonthHtml(d)}${weatherHtml()}
    <div class="stack">
    ${isToday ? dayCheckinHtml(d, needReview) : d <= today() ? trackCard(d) + gPastHtml(d) : ''}${isToday ? portfolioLine() : ''}${isToday ? wakeCardHtml() : ''}
    ${nextUpHtml(d, timed)}
    ${trayHtml(d, b)}
    <h2 style="font-size:16px;margin:12px 2px 8px">Agenda</h2>
    ${allDay.length ? `<div class="allday">${allDay.map(e => `<span>${esc(e.title)}</span>`).join('')}</div>` : ''}
      ${calLegendHtml(c)}${agendaStatusHtml(d, c)}${calMsg}${timelineHtml(d, timed, b.timed, c)}
    ${c && c.errors && c.errors.length ? `<div class="errbox">Some calendars could not be read: ${esc(c.errors.map(e => e.calendar).join(', '))}</div>` : ''}
    </div>`;
}

// Check-in on the readiness score (today's morning assessment from last night's sleep). All the data is open until you answer; then it is one line with Show data.
// Your answer is saved next to the score and never changes the calculation.
const RDCHK = { correct: 'Feels right', better: 'I feel better', worse: 'I feel worse' };
let rdOpen = false, rdDraft = null; // rdDraft keeps an unsaved comment while the screen redraws
(function () {
  const st = document.createElement('style');
  st.textContent = `.cardhead{font-size:14px}.cardhead .ckh{font-size:14px;font-weight:600}.cardhead .muted{font-size:14px}
  .ycard{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px}
  .ckrow{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:10px 12px 0}.ckrow .ckhint{font-size:12px;margin-top:2px}
  .ckrow.one{align-items:center;padding-bottom:10px}
  .ctitle{padding:10px 12px 0}
  .rdbox{padding:8px 12px 12px}.rd.big{padding:14px 16px;gap:16px;cursor:default}.rd.big .n{font-size:56px;min-width:84px}.rd.big .n small{font-size:20px}.rd.big .t b{font-size:21px;margin-bottom:3px}.rd.big .t span{font-size:14px}
  .rdpart{margin-top:12px}.rdbox .ask{font-size:14px;margin:12px 0 8px}.rdbox .rdchk-btns{display:flex;gap:8px}.rdbox .rdchk-btns .ckbtn{font-size:13px;min-height:46px;padding:6px 4px}.rdbox .field{margin-top:0}.rdbox .ckbtn.sel{background:var(--acc);color:var(--onacc)}`;
  document.head.appendChild(st);
})();
const rdDate = x => parseYmd(x).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
function readinessDataHtml(r, d) {
  const tot = r.parts.reduce((a, q) => a + q.w, 0);
  return `${r.ill ? `<div class="errbox">You marked today as ill or injured, so the score is held at 5. Untick it on the day screen if that changes.</div>` : ''}
    ${r.flags.length ? `<div class="errbox">${r.capped ? 'The score is held at 5 because ' : 'Worth watching: '}${esc(r.flags.join(', '))}. These can come before an illness. Treat today as a lighter day.</div>` : ''}
    ${r.parts.map(p => `<div class="rdpart"><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-weight:600">${esc(p.name)}</b><span class="muted num" style="font-size:12px">${Math.round(p.pts)} of 100 · ${Math.round(p.w / tot * 100)}%</span></div><div class="bar2"><i style="width:${Math.round(p.pts)}%"></i></div><div class="muted" style="font-size:13px;margin-top:3px">${esc(p.text)}. ${esc(p.hint)}</div></div>`).join('')}
    ${r.missing.length ? `<p class="muted" style="font-size:13px;margin-top:14px">Not included yet: ${esc(r.missing.join(', '))}${r.learning < 7 ? `. Your baseline needs at least 7 days of data (you have ${r.learning}).` : '. No figure for it today.'}</p>` : ''}
    ${sleepChartHtml(d)}`;
}
function readinessCheckHtml(d, r, entry) {
  if (r.pending) return '';
  const c = entry.readinessCheck, done = !!(c && RDCHK[c.v]);
  if (done && !rdOpen) return `<div class="ckrow one cardhead"><div><b class="ckh">Check-in</b> <span class="muted">· ${r.score}/10</span></div><button class="layout-log" data-act="rdchk-toggle">Show data</button></div>`;
  const note = rdDraft != null ? rdDraft : (done ? (c.note || '') : '');
  const card = readinessCard(d).replace('<button class="rd" data-act="readiness">', '<div class="rd big">').replace(/<\/button>$/, '</div>');
  return `<div class="ckrow cardhead"><div><b class="ckh">Check-in</b> <span class="muted">· Readiness today</span><div class="muted ckhint">${esc(rdDate(d))} · from last night's sleep and recent load</div></div>${done ? '<button class="layout-log" data-act="rdchk-toggle">Hide data</button>' : ''}</div>
    <div class="rdbox">${card}${readinessDataHtml(r, d)}
    <div class="muted ask">Comment (optional), then tap a feeling to ${done ? 'change your answer' : 'save today\u2019s check-in'}</div>
    <input class="field" id="rdchkNote" maxlength="300" placeholder="Comment (optional)" value="${esc(note)}" autocomplete="off">
    <div class="rdchk-btns" style="margin-top:8px">${Object.entries(RDCHK).map(([k, l]) => `<button class="ckbtn${done && c.v === k ? ' sel' : ''}" data-rdchk="${k}">${l}</button>`).join('')}</div></div>`;
}
/* ----- gratitude journal: thankful lines saved in the day entry itself, so the daily backup and restore already cover them ----- */
let gEdit = null, gEditDraft = '', gDraft = ''; // gEdit: line being edited; gDraft keeps an unsaved new line while the screen redraws
const gList = d => (S.reviews[d] && Array.isArray(S.reviews[d].grateful) ? S.reviews[d].grateful : []);
function gSet(d, list) {
  const r = { ...(S.reviews[d] || {}), grateful: list, updatedAt: Date.now() };
  const empty = !r.mood && !r.energy && !r.alcohol && !r.sex && !r.travel && !r.ill && !suppsTaken(r).length && !r.water && !drinkTotal(r) && !(r.tags || []).length && !(r.did || '').trim() && !(r.win || '').trim() && !r.readinessCheck && !list.length;
  if (empty) delete S.reviews[d]; else S.reviews[d] = r;
  save();
}
// Consecutive days with a line, counting back from today; a quiet today does not break it until tomorrow. Days before launch never count.
function gStreak() {
  const since = S.settings.gratefulSince; if (!since) return 0;
  let d = gList(today()).length ? today() : addDays(today(), -1), n = 0;
  while (d >= since && gList(d).length) { n++; d = addDays(d, -1); }
  return n;
}
// Oldest day since launch without a line, plus how many more are missing after it. Never counts today or pre-launch days.
function gMissed() {
  const since = S.settings.gratefulSince; if (!since) return null;
  let d = addDays(today(), -1), oldest = null, count = 0;
  while (d >= since) { if (!gList(d).length) { count++; oldest = d; } d = addDays(d, -1); }
  return oldest ? { date: oldest, more: count - 1 } : null;
}
const gTime = at => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function gRows(d) {
  return gList(d).map(e => gEdit === e.id
    ? `<div style="margin:0 2px 8px"><input class="field" style="margin:0;width:100%;box-sizing:border-box" id="gEditField" maxlength="300" value="${esc(gEditDraft)}" autocomplete="off"><div style="display:flex;gap:8px;margin-top:8px"><button class="btn day" style="flex:1" data-gact="save" data-date="${d}" data-id="${e.id}">Save</button><button class="btn" style="flex:1" data-gact="cancel">Cancel</button></div></div>`
    : `<div style="display:flex;align-items:center;gap:6px;font-size:13px;line-height:1.6"><button data-gact="edit" data-date="${d}" data-id="${e.id}" style="flex:1;min-width:0;text-align:left;border:0;background:none;padding:2px 0;color:inherit;font:inherit;cursor:pointer">${esc(e.text)} <span class="muted">· ${gTime(e.at)}</span></button><button class="layout-log" style="padding:4px 6px" data-gact="del" data-date="${d}" data-id="${e.id}" aria-label="Delete this line">✕</button></div>`).join('');
}
function gAddRow(d, placeholder) {
  return `<div style="display:flex;gap:8px"><input class="field" style="margin:0" id="gNew" maxlength="300" placeholder="${placeholder}" value="${esc(gDraft)}" autocomplete="off"><button class="btn day" style="flex:none" data-gact="add" data-date="${d}">Add</button></div>`;
}
// The journal lives inside the Today-so-far card for today, and as its own card under the day's summary for past dates.
function gSectionHtml(d) {
  const n = gStreak(), list = gList(d);
  return `<div id="grateful" style="border-top:1px solid var(--line);margin-top:12px;padding-top:10px"><div><b style="font-size:13px">Grateful</b> <span class="muted" style="font-size:12px">${n ? `· ${n}-day streak ` : ''}· since ${esc(shortDate(S.settings.gratefulSince))}</span></div>${list.length ? '<div class="muted" style="font-size:12px;margin:4px 2px 2px">Tap a line to edit it.</div>' : '<div class="muted" style="font-size:12px;margin:4px 2px 6px">Add a line any time today, as many as you like.</div>'}<div style="margin:0 2px 8px">${gRows(d)}</div>${gAddRow(d, 'Today I\u2019m grateful for\u2026')}</div>`;
}
function gPastHtml(d) {
  return `<div class="card layout-checkin" id="grateful"><div class="ctitle cardhead"><b class="ckh">Grateful</b> <span class="muted">· ${esc(rdDate(d))}</span></div><div style="padding:2px 12px 12px">${gList(d).length ? '<div class="muted" style="font-size:12px;margin:6px 2px 2px">Tap a line to edit it.</div>' : ''}<div style="margin:0 2px 8px">${gRows(d)}</div>${gAddRow(d, 'Add a line for this day\u2026')}</div></div>`;
}
function gAct(a, d, id) {
  const list = gList(d);
  if (a === 'add') { const t = (($('gNew') ? $('gNew').value : gDraft) || '').trim().slice(0, 300); if (!t) return; gDraft = ''; gSet(d, [...list, { id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t, at: Date.now() }]); render(); }
  else if (a === 'del') { if (gEdit === id) gEdit = null; gSet(d, list.filter(e => e.id !== id)); render(); }
  else if (a === 'edit') {
    const entry = list.find(e => e.id === id); if (!entry) return;
    gDraft = $('gNew') ? $('gNew').value : gDraft;
    gEdit = id; gEditDraft = entry.text; render();
    const input = $('gEditField');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }
  else if (a === 'save') { const t = ($('gEditField') ? $('gEditField').value : '').trim().slice(0, 300); gEdit = null; if (t) gSet(d, list.map(e => e.id === id ? { ...e, text: t } : e)); render(); }
  else if (a === 'cancel') { gEdit = null; render(); }
  else if (a === 'goto') { gDraft = ''; gEdit = null; viewDate = d; render(); loadDay(viewDate); const el = $('grateful'); if (el) el.scrollIntoView({ block: 'start' }); }
}
function dayCheckinHtml(d, needReview) {
  const r = readiness(d), entry = S.reviews[d] || {}, h = S.health[d] || {}, locked = lockedNow();
  // One line that is always visible: steps, HRV, calories burned and water. Tap the chevron for the detail and the counters.
  const ik = (S.intake || {})[d];
  const line = [r.pending ? 'Readiness pending' : '', h.steps != null ? `${fmt(h.steps)} steps` : '', typeof h.hrv === 'number' ? `HRV ${Math.round(h.hrv)} ms` : '', h.caloriesOut != null ? `${fmt(h.caloriesOut)} kcal` : '', ik && !ik.empty && ik.kcal != null ? `${ik.hasEstimate ? '≈' : ''}${fmt(ik.kcal)} eaten` : '', `💧 ${entry.water || 0}`, drank(entry) ? `🍺 ${drinkTotal(entry)}` : '', gList(d).length ? `🙏 ${gList(d).length}` : ''].filter(Boolean).map(x => `<span style="white-space:nowrap">${esc(x)}</span>`).join(' · ');
  const review = needReview ? `<div class="card ycard cardhead"><span><b class="ckh">Review</b> <span class="muted">· ${esc(rdDate(addDays(d, -1)))} · not logged</span></span><button class="layout-log" data-act="review-yesterday">Log it ›</button></div>` : '';
  const gm = gMissed(), gmiss = gm ? `<div class="card ycard cardhead"><span><b class="ckh">Grateful</b> <span class="muted">· nothing on ${esc(rdDate(gm.date))}${gm.more ? ` · + ${gm.more} more` : ''}</span></span><button class="layout-log" data-gact="goto" data-date="${gm.date}">Add it ›</button></div>` : '';
  const check = r.pending ? '' : `<div class="card layout-checkin">${readinessCheckHtml(d, r, entry)}</div>`;
  const today = `<div class="card layout-checkin"><div class="ctitle cardhead"><b class="ckh">Today so far</b> <span class="muted">· ${esc(rdDate(d))}</span></div><details class="layout-checkin" id="dayCheckDetails" ${dayCheckOpen ? 'open' : ''}><summary><span class="muted ckline">${line}</span><span class="layout-chevron">⌄</span><span class="ckbtns"><button class="ckbtn layout-water" data-cnt data-date="${d}" data-key="water" data-by="1" aria-label="Add a glass of water">+ 💧 Water</button>${drank(entry) && !locked ? `<button class="ckbtn layout-beer" data-cnt data-date="${d}" data-key="beer" data-by="1" aria-label="Add a beer">+ 🍺 Beer</button>` : ''}</span></summary><div class="layout-checkin-content">${r.pending ? readinessCard(d) : ''}${healthLine(d, false)}${ik && !ik.empty && ik.kcal != null ? `<div class="vit num" style="margin-top:10px"><div><b>${ik.hasEstimate ? '≈' : ''}${fmt(ik.kcal)}</b><span>${d === ymd(new Date()) ? 'kcal eaten so far' : 'kcal eaten'}${ik.updatedAt ? ' · ' + new Date(ik.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</span></div></div>` : ''}${ik && !ik.empty && ik.hasEstimate ? `<div class="estnote">Eaten includes photo estimates, so it can be off. <a href="https://caloriesin-n-out.github.io/Calorie-tracker/" target="_blank" rel="noopener">Check entries in Calorie Tracker ›</a></div>` : ''}${ik && !ik.empty && !ik.hasEstimate ? `<p class="health" style="margin-top:8px"><a href="https://caloriesin-n-out.github.io/Calorie-tracker/" target="_blank" rel="noopener">Check entries in Calorie Tracker ›</a></p>` : ''}<div class="track" style="margin-top:8px">${trackHtml(d, false, locked)}</div>${gSectionHtml(d)}</div></details></div>`;
  return review + gmiss + check + today;
}
/* ----- wake-up alarm: one tap opens the MyDay Alarm app on this phone with the time; you confirm it there ----- */
const ALARM_DEFAULT_TIMES = ['06:30', '07:00', '07:30'];
const alarmTimes = () => (Array.isArray(S.settings.alarmTimes) && S.settings.alarmTimes.length === 3 ? S.settings.alarmTimes : ALARM_DEFAULT_TIMES);
let wakeBusy = false, wakeNote = null; // session only: a launch in progress / the last launch failure
// "Pair with MyDay" in the alarm app opens this page with #pair=<key>. Keep the key on this phone and remove it from the address.
(function () {
  if (typeof AlarmLink === 'undefined') return;
  const key = AlarmLink.readPairFragment(location.hash);
  if (key === null) return;
  S.settings.alarmKey = key; save();
  history.replaceState(null, '', location.pathname + location.search);
  setTimeout(() => toast('Paired with MyDay Alarm. Wake-up taps now set the alarm directly.'), 600);
})();
// The alarm app answers a direct set (and "Check") by opening MyDay with a signed #alarm=... address. Only a fresh answer signed with this phone's key is believed.
let alarmReturn = false; // true when this page load is the alarm app answering: keep the view steady instead of reloading everything
(function () {
  if (typeof AlarmLink === 'undefined') return;
  const cb = AlarmLink.readAlarmsFragment(location.hash) || AlarmLink.readCallbackFragment(location.hash);
  if (cb === null) return;
  alarmReturn = true;
  history.replaceState(null, '', location.pathname + location.search);
  AlarmLink.verifyCallback(cb, S.settings.alarmKey, Date.now()).then(ok => {
    if (!ok) return;
    const prev = S.settings.alarmLast && S.settings.alarmLast.via === 'companion' ? S.settings.alarmLast : {};
    S.settings.alarmLast = cb.items
      ? Object.assign({}, prev, { via: 'companion', direct: true, alarms: cb.items, status: undefined, trigger: undefined, checkedAt: cb.at, at: prev.at || cb.at })
      : Object.assign({}, prev, { via: 'companion', direct: true, alarms: undefined, status: cb.state, trigger: cb.trigger, checkedAt: cb.at, at: prev.at || cb.at });
    wakeOpen = true; wakeNote = null; save(); render(); showWakeCard();
  });
})();
const isPaired = () => typeof AlarmLink !== 'undefined' && AlarmLink.isValidKey(S.settings.alarmKey);
// Chrome comes back here (instead of the Play Store) when the alarm app is missing or disabled.
(function () {
  if (typeof AlarmLink === 'undefined') return; // helper script not loaded (e.g. flaky network): the rest of the app must still work
  const missing = AlarmLink.readMissingReturn(location.search);
  if (missing === null && !new URLSearchParams(location.search).has(AlarmLink.MISSING_PARAM)) return;
  const l = S.settings.alarmLast;
  if (l && l.via === 'companion' && Date.now() - l.at < 30000) { delete S.settings.alarmLast; save(); } // the page-left signal fired as Chrome redirected; nothing was opened
  if (missing !== null) { wakeOpen = true; wakeNote = { time: missing, why: 'missing' }; }
  history.replaceState(null, '', location.pathname);
})();
function wakeCardHtml() {
  const last = S.settings.alarmLast;
  if (!wakeOpen) return `<div class="card layout-checkin"><div class="ckrow one cardhead"><div><b class="ckh">Wake up</b></div><button class="layout-log" data-act="wake-toggle">Set alarm</button></div></div>`;
  const when = last ? esc(new Date(last.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })) : '';
  const fmt = ms => esc(new Date(ms).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
  const clock = ms => esc(new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const chips = `<div class="chips" style="margin:8px 0 0">${isPaired() ? '<button class="chip" data-act="wake-check">Check</button>' : ''}<button class="chip" data-act="wake-open">Open alarm app</button></div>`;
  const kindName = { w: 'Wake-up', t: 'Tennis', o: 'Other alarm' };
  const rows = last && last.alarms ? last.alarms.filter(x => x.trigger > Date.now()) : [];
  const listHtml = !(last && last.alarms) ? '' : `<div style="margin:10px 0 0"><div style="font-weight:600;font-size:15px">${rows.length ? 'Alarms set' : 'No alarms are set'}</div>${rows.map(x => `<div style="display:flex;align-items:center;gap:8px;margin:6px 0"><div style="flex:1;min-width:0"><b>${kindName[x.kind] || 'Alarm'}</b> · ${fmt(x.trigger)}${x.paused ? ' <span class="muted">(paused: the alarm app needs a permission)</span>' : ''}</div><button class="chip" data-wake-cancel="${x.trigger}">${wakeCancelArmed === x.trigger ? 'Tap again to cancel' : 'Cancel'}</button></div>`).join('')}<div class="muted" style="font-size:12px;margin-top:2px">Confirmed by MyDay Alarm at ${clock(last.checkedAt)}. If you change something in the alarm app, tap Check.</div>${chips}</div>`;
  const confirmedHtml = !(last && last.status) ? '' : `<div style="margin:10px 0 0"><div style="font-weight:600;font-size:15px">${last.status === 'set' ? 'Alarm set for ' + fmt(last.trigger) : last.status === 'none' ? 'No wake-up is set' : 'Wake-up is paused'}</div><div class="muted" style="font-size:12px;margin-top:1px">${last.status === 'suspended' ? 'The alarm app needs a permission before it can ring. Open it to fix.' : 'Confirmed by MyDay Alarm at ' + clock(last.checkedAt) + '.'} If you change it in the alarm app, tap Check.</div>${chips}</div>`;
  const lastHtml = last && last.alarms ? listHtml : last && last.status ? confirmedHtml : !last ? '' : `<div style="margin:10px 0 0"><div style="font-weight:600;font-size:15px">${last.direct ? 'Sent' : 'Opened alarm app with'} ${esc(last.time)}${last.direct ? ' to your alarm app' : ''}</div><div class="muted" style="font-size:12px;margin-top:1px">${when} · ${last.direct ? 'MyDay cannot see whether it is set. A notification from MyDay Alarm says what was set.' : 'MyDay cannot see whether it is set. Check in app.'}</div>${chips}</div>`;
  const noteHtml = !wakeNote ? '' : `<div role="alert" style="margin:10px 0 0;font-size:13px"><b>${wakeNote.why === 'android' ? 'The alarm app only opens on your Android phone.' : wakeNote.why === 'missing' ? 'The alarm app is not installed or is turned off, so nothing was set.' : 'Could not open the alarm app, so nothing was set.'}</b><div class="muted" style="margin-top:3px">${wakeNote.why === 'android' ? 'Open this page on the phone, or set the alarm in the Clock app.' : wakeNote.why === 'missing' ? `Install or enable “MyDay Alarm”, then try again. To wake up on time now, set ${esc(wakeNote.time)} in the Clock app.` : 'Open “MyDay Alarm” on your phone and tap Arm, or set the alarm in the Clock app. If it is not installed, install it first.'}</div>${wakeNote.why === 'android' ? '' : `<div class="chips" style="margin:8px 0 0"><button class="chip" data-act="wake-retry">Try again</button></div>`}</div>`;
  return `<div class="card layout-checkin" id="wakeCard"><div class="ckrow one cardhead"><div><b class="ckh">Wake up</b></div><button class="layout-log" data-act="wake-toggle">Hide</button></div>
    <div class="rdbox"><div class="muted" style="font-size:12px;margin:-4px 0 8px">${isPaired() ? 'paired: the alarm app sets it and sends you a notification' : 'opens your alarm app, where you confirm it'}</div><div class="chips" style="margin:0">${alarmTimes().map(t => `<button class="chip" data-wake="${esc(t)}">${esc(t)}</button>`).join('')}<button class="chip" data-act="wake-pick">Pick a time…</button></div>
    ${noteHtml}${lastHtml}</div></div>`;
}
/** After the alarm app's answer the page has just loaded: put the Wake up card in view, where you left off. */
function showWakeCard() {
  const go = () => { const el = $('wakeCard'); if (el) el.scrollIntoView({ block: 'center' }); };
  go(); requestAnimationFrame(go); setTimeout(go, 500);
}
/** Open the alarm app's own screen, or ask it what is set (the answer comes back signed and is shown on the card). Neither changes any alarm. */
function launchControl(url) {
  if (wakeBusy) return;
  if (typeof AlarmLink === 'undefined') { toast('The alarm link did not load. Reload MyDay and try again.'); return; }
  if (!AlarmLink.isAndroid(navigator.userAgent)) { toast('The alarm app only opens on your Android phone.'); return; }
  wakeBusy = true;
  AlarmLink.launch(url, { document, window, setTimeout, clearTimeout }, result => { wakeBusy = false; if (result === 'not-opened') toast('Could not reach the alarm app.'); });
}
const alarmFallback = () => AlarmLink.buildFallbackUrl((S.settings.alarmLast && AlarmLink.isValidTime(S.settings.alarmLast.time) && S.settings.alarmLast.time) || alarmTimes()[1], location.href);
function openAlarmApp() { if (typeof AlarmLink !== 'undefined') launchControl(AlarmLink.buildOpenIntentUrl(alarmFallback())); else launchControl(''); }
function cancelAlarm(trigger) {
  if (typeof AlarmLink === 'undefined' || !isPaired()) { openAlarmApp(); return; }
  toast('Cancelling\u2026');
  launchControl(AlarmLink.buildCancelIntentUrl(S.settings.alarmKey, trigger, alarmFallback()));
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-wake-cancel]');
  if (!b) return;
  const t = Number(b.dataset.wakeCancel);
  if (wakeCancelArmed === t) { wakeCancelArmed = null; render(); cancelAlarm(t); return; }
  wakeCancelArmed = t; render();
  setTimeout(() => { if (wakeCancelArmed === t) { wakeCancelArmed = null; if (!$('overlay').innerHTML) render(); } }, 5000);
});
function checkAlarm() {
  if (typeof AlarmLink === 'undefined' || !isPaired()) { openAlarmApp(); return; }
  toast('Asking the alarm app…');
  launchControl(AlarmLink.buildStatusIntentUrl(S.settings.alarmKey, alarmFallback()));
}
/** Hand the time to the native app and stop. MyDay never sets the alarm itself and never claims it is armed. */
function openCompanion(time) {
  if (wakeBusy) return; // duplicate taps while the first launch is still being detected
  if (typeof AlarmLink === 'undefined') { toast('The alarm link did not load. Reload MyDay and try again, or set the alarm in the Clock app.'); return; }
  if (!AlarmLink.isValidTime(time)) { toast('That is not a valid time.'); return; }
  if (!AlarmLink.isAndroid(navigator.userAgent)) { wakeNote = { time, why: 'android' }; render(); return; }
  wakeBusy = true; wakeNote = null;
  const key = isPaired() ? S.settings.alarmKey : null;
  AlarmLink.launch(AlarmLink.buildIntentUrl(time, AlarmLink.buildFallbackUrl(time, location.href), key), { document, window, setTimeout, clearTimeout }, result => {
    wakeBusy = false;
    // A paired hand-over shows no screen, so this page may stay in front and look like "nothing opened". If the app is
    // missing Chrome returns here with ?alarmapp=missing (handled on load), so staying put means it was delivered.
    if (result === 'opened' || key) {
      S.settings.alarmLast = { time, at: Date.now(), via: 'companion', direct: !!key }; save();
      toast(key ? `Sent ${time} to your alarm app. A notification from MyDay Alarm confirms it.` : `Opened the alarm app with ${time}. Confirm it there.`);
    } else wakeNote = { time, why: 'launch' };
    render();
  });
}
function openWakePicker() {
  openSheet(`<h2>Wake up at</h2><p class="muted" style="margin:2px 0 8px">The time opens your alarm app, where you confirm the date and time.</p>
    <input class="field" type="time" id="wakeTime" value="${esc(alarmTimes()[0])}">
    <div class="row" style="margin-top:14px"><button class="btn day" id="wakeGo">Set alarm</button><button class="btn" id="wakeNo">Cancel</button></div>`);
  $('wakeNo').onclick = closeSheet;
  $('wakeGo').onclick = () => { const v = $('wakeTime').value; if (!/^\d{2}:\d{2}$/.test(v)) return; closeSheet(); openCompanion(v); };
}
/** The next meetings of today, so the day's shape is clear before the to-dos. */
function nextUpHtml(d, timed) {
  if (d !== today()) return '';
  const now = Date.now(), list = timed.filter(e => Date.parse(e.end) > now).slice(0, 3);
  if (!list.length) return '';
  return `<div class="card nextup"><h3>Next up</h3>${list.map(e => { const live = Date.parse(e.start) <= now; return `<button class="nuw" data-ev="${esc(evKey(e))}"><span class="nut num">${live ? 'Now' : esc(timeStr(e.start))}</span><span class="nun">${esc(e.title)}${e.location ? `<small>${esc(e.location)}</small>` : e.video ? '<small>Video call</small>' : ''}</span></button>`; }).join('')}</div>`;
}
/* ----- readiness for training (1 to 10), from your own sleep, resting heart rate, HRV and recent load ----- */
const median = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// Your normal for a metric: the median of up to 28 earlier days, and how much it usually varies (robust spread, with a floor so tiny wobbles do not count).
function baseline(metric, date, floor) {
  const v = [];
  for (let i = 1; i <= 28; i++) { const x = (S.health[addDays(date, -i)] || {})[metric]; if (typeof x === 'number') v.push(x); }
  if (v.length < 7) return { n: v.length, ok: false };
  const med = median(v), mad = median(v.map(x => Math.abs(x - med))) * 1.4826;
  return { n: v.length, ok: true, med, sd: Math.max(mad, floor) };
}
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function readiness(date) {
  const h = S.health[date] || {};
  if (typeof h.sleepMinutes !== 'number') return { pending: true };
  const parts = [];
  // Sleep: nothing under 4 hours, full marks at 8, with a little credit for deep and REM making up around 40 percent of it.
  const dScore = clamp((h.sleepMinutes - 240) / 240, 0, 1) * 100;
  const stage = typeof h.sleepDeepMin === 'number' ? (h.sleepDeepMin + (h.sleepRemMin || 0)) / h.sleepMinutes : null;
  parts.push({ k: 'sleep', name: 'Sleep', w: 0.35, pts: stage == null ? dScore : dScore * 0.8 + Math.min(1, stage / 0.4) * 20, text: `${dur(h.sleepMinutes)}${stage != null ? `, ${Math.round(stage * 100)}% deep and REM` : ''}`, hint: 'Full marks from 8 hours.' });
  const bHrv = baseline('hrv', date, 3), bRhr = baseline('restingHr', date, 1.5);
  if (typeof h.hrv === 'number' && bHrv.ok) { const z = (h.hrv - bHrv.med) / bHrv.sd; parts.push({ k: 'hrv', name: 'Heart rate variability', w: 0.25, pts: clamp(60 + 20 * z, 0, 100), text: `${Math.round(h.hrv)} ms, ${h.hrv >= bHrv.med ? '+' : '−'}${Math.abs(Math.round(h.hrv - bHrv.med))} vs your usual ${Math.round(bHrv.med)}`, hint: 'Higher than your normal is better.' }); }
  if (typeof h.restingHr === 'number' && bRhr.ok) { const z = (h.restingHr - bRhr.med) / bRhr.sd; parts.push({ k: 'rhr', name: 'Resting heart rate', w: 0.25, pts: clamp(60 - 20 * z, 0, 100), text: `${Math.round(h.restingHr)} bpm, ${h.restingHr >= bRhr.med ? '+' : '−'}${Math.abs(Math.round(h.restingHr - bRhr.med))} vs your usual ${Math.round(bRhr.med)}`, hint: 'Lower than your normal is better.' }); }
  // Recent load: the last two days of activity against your own 28-day average.
  const load = [1, 2].map(i => (S.health[addDays(date, -i)] || {}).activeKcal).filter(x => typeof x === 'number'), bLoad = baseline('activeKcal', date, 50);
  if (load.length && bLoad.ok) { const ratio = (load.reduce((a, b) => a + b, 0) / load.length) / bLoad.med; parts.push({ k: 'load', name: 'Recent training load', w: 0.15, pts: clamp(100 - (ratio - 0.7) * 100, 20, 100), text: ratio <= 0.85 ? 'lighter than usual' : ratio <= 1.15 ? 'about your usual' : `${Math.round((ratio - 1) * 100)}% above your usual`, hint: 'A heavy last two days lowers it.' }); }
  const wSum = parts.reduce((a, p) => a + p.w, 0), base = parts.reduce((a, p) => a + p.w * p.pts, 0) / wSum;
  // Body signals that look like the start of an illness cap the score.
  const flags = [];
  if (typeof h.skinTempDelta === 'number' && h.skinTempDelta >= 0.8) flags.push(`skin temperature ${h.skinTempDelta.toFixed(1)}°C above your normal`);
  const bBr = baseline('breathingRate', date, 0.4);
  if (typeof h.breathingRate === 'number' && bBr.ok && h.breathingRate - bBr.med >= 1.5) flags.push(`breathing rate up ${(h.breathingRate - bBr.med).toFixed(1)} per minute`);
  const bOx = baseline('spo2', date, 0.5);
  if (typeof h.spo2 === 'number' && bOx.ok && bOx.med - h.spo2 >= 2) flags.push(`blood oxygen ${(bOx.med - h.spo2).toFixed(1)} points below usual`);
  // An average night with average vitals lands around 7. With only sleep to go on, it cannot claim more than 7.
  let raw = 1 + 9 * clamp((base - 10) / 90, 0, 1);
  if (parts.length < 3) raw = Math.min(raw, 7);
  const ill = !!(S.reviews[date] || {}).ill; // you said you are ill or injured
  const capped = (flags.length > 0 || ill) && raw > 5;
  const score = clamp(Math.round(capped ? 5 : raw), 1, 10);
  const label = score >= 8 ? 'Good to go hard' : score >= 6 ? 'Normal training' : score >= 4 ? 'Keep it light' : 'Rest or recover';
  const missing = [!parts.some(p => p.k === 'hrv') && 'HRV', !parts.some(p => p.k === 'rhr') && 'resting heart rate', !parts.some(p => p.k === 'load') && 'training load'].filter(Boolean);
  return { score, label, parts, flags, ill, capped, missing, base: Math.round(base), learning: Math.min(bHrv.n, bRhr.n) };
}
function readinessColor(sc) { return sc >= 8 ? 'var(--good)' : sc >= 6 ? 'var(--ink)' : sc >= 4 ? 'var(--warn)' : 'var(--danger)'; }
function readinessCard(date) {
  const r = readiness(date);
  if (r.pending) return `<div class="rd" style="cursor:default"><span class="n muted">–<small>/10</small></span><span class="t"><b>Readiness for training</b><span>Waiting for last night's sleep data. Refresh after your watch has synced.</span></span></div>`;
  const note = r.ill ? 'You marked yourself ill or injured, so it is held at 5.' : r.flags.length ? `Body signals look off: ${r.flags[0]}.` : r.missing.length ? `Based on ${r.parts.map(p => p.name.toLowerCase()).join(' and ')}.` : 'Sleep, HRV, resting heart rate and recent load.';
  return `<button class="rd" data-act="readiness"><span class="n" style="color:${readinessColor(r.score)}">${r.score}<small>/10</small></span><span class="t"><b>${r.label}</b><span>${esc(note)}</span></span></button>`;
}
/** The last 14 nights as stacked bars: deep, REM and the rest of the sleep, with a line at 8 hours. */
function sleepChartHtml(date) {
  const rows = Array.from({ length: 14 }, (_, i) => { const d = addDays(date, i - 13); return { d, h: S.health[d] || {} }; });
  const have = rows.filter(x => typeof x.h.sleepMinutes === 'number');
  if (have.length < 2) return '';
  const max = Math.max(600, ...have.map(x => x.h.sleepMinutes)), W = 320, H = 132, top = 8, bot = 22, step = (W - 8) / 14, bw = 16, y = m => top + (H - top - bot) * (1 - m / max);
  const C = { deep: '#5b7cfa', rem: '#b26be0', light: '#4fb3a9' };
  const bars = rows.map((x, i) => {
    const t = x.h.sleepMinutes, bx = 4 + i * step; if (typeof t !== 'number') return '';
    const staged = typeof x.h.sleepDeepMin === 'number', deep = staged ? x.h.sleepDeepMin : 0, rem = staged ? (x.h.sleepRemMin || 0) : 0, light = Math.max(0, t - deep - rem);
    let acc = 0; const seg = (m, c) => { if (m <= 0) return ''; const r = `<rect x="${bx.toFixed(1)}" y="${y(acc + m).toFixed(1)}" width="${bw}" height="${(y(acc) - y(acc + m)).toFixed(1)}" fill="${c}" rx="2"/>`; acc += m; return r; };
    return `<g><title>${esc(shortDate(x.d))}: ${esc(dur(t))}${staged ? `, deep ${esc(dur(deep))}, REM ${esc(dur(rem))}` : ''}</title>${seg(deep, C.deep)}${seg(rem, C.rem)}${seg(light, C.light)}</g>`;
  }).join('');
  const labels = rows.map((x, i) => `<text x="${(4 + i * step + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="9" fill="currentColor" opacity="${x.d === date ? 1 : .55}" font-weight="${x.d === date ? 700 : 400}">${esc(parseYmd(x.d).toLocaleDateString([], { weekday: 'narrow' }))}</text>`).join('');
  const avg = k => { const v = have.map(x => x.h[k]).filter(n => typeof n === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const aT = avg('sleepMinutes'), aD = avg('sleepDeepMin'), aR = avg('sleepRemMin');
  return `<div class="sleepchart"><b style="font-weight:600">Sleep, last 14 nights</b>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sleep per night for the last 14 nights, split into deep, REM and other sleep">
      <line x1="0" x2="${W}" y1="${y(480).toFixed(1)}" y2="${y(480).toFixed(1)}" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 3"/><text x="${W}" y="${(y(480) - 3).toFixed(1)}" text-anchor="end" font-size="9" fill="currentColor" opacity=".6">8 h</text>
      ${bars}${labels}</svg>
    <div class="sleepkey"><span><i style="background:${C.deep}"></i>Deep</span><span><i style="background:${C.rem}"></i>REM</span><span><i style="background:${C.light}"></i>Other</span></div>
    <p class="muted num" style="font-size:13px;margin:6px 0 0">Average ${esc(dur(Math.round(aT)))}${aD != null ? ` · deep ${esc(dur(Math.round(aD)))}` : ''}${aR != null ? ` · REM ${esc(dur(Math.round(aR)))}` : ''} over ${have.length} nights.</p></div>`;
}
function openReadiness() {
  const r = readiness(viewDate);
  if (r.pending) return openSheet(`<h2>Readiness for training</h2><p class="muted">There is no sleep figure for ${esc(dayLabel(viewDate).toLowerCase())} yet. It appears once your watch has synced last night's sleep.</p><div class="row" style="margin-top:14px"><button class="btn day" id="rdOk">Close</button></div>`) || ($('rdOk').onclick = closeSheet);
  openSheet(`<h2><span style="color:${readinessColor(r.score)}">${r.score}/10</span> · ${r.label}</h2>
    <p class="muted" style="margin:2px 0 8px">${esc(longDate(viewDate))}. Each part is scored against your own normal over the last 28 days.</p>
    ${r.ill ? `<div class="errbox">You marked ${esc(dayLabel(viewDate).toLowerCase())} as ill or injured, so the score is held at 5. Untick it on the day screen if that changes.</div>` : ''}
    ${r.flags.length ? `<div class="errbox">${r.capped ? 'The score is held at 5 because ' : 'Worth watching: '}${esc(r.flags.join(', '))}. These can come before an illness. Treat today as a lighter day.</div>` : ''}
    ${r.parts.map(p => `<div style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-weight:600">${esc(p.name)}</b><span class="muted num">${Math.round(p.pts)} of 100 · ${Math.round(p.w / r.parts.reduce((a, q) => a + q.w, 0) * 100)}% of the score</span></div><div class="bar2"><i style="width:${Math.round(p.pts)}%"></i></div><div class="muted" style="font-size:13px;margin-top:3px">${esc(p.text)}. ${esc(p.hint)}</div></div>`).join('')}
    ${r.missing.length ? `<p class="muted" style="font-size:13px;margin-top:14px">Not included yet: ${esc(r.missing.join(', '))}${r.learning < 7 ? `. Your baseline needs at least 7 days of data (you have ${r.learning}).` : '. No figure for it today.'}</p>` : ''}
    ${sleepChartHtml(viewDate)}
    <p class="muted" style="font-size:12px;margin-top:14px">A rule of thumb from your own numbers, not medical advice. If you feel unwell, listen to your body over this score.</p>
    <div class="row" style="margin-top:14px"><button class="btn day" id="rdOk">Close</button></div>`);
  $('rdOk').onclick = closeSheet;
}

/* ----- inbox ----- */
const mailBodies = {}, mailOpen = new Set(); // mail text is kept in memory only, never saved on the phone
function toggleMail(id) {
  if (mailOpen.has(id)) mailOpen.delete(id);
  else { mailOpen.add(id); if (!mailBodies[id] || mailBodies[id].error) loadMailBody(id); }
  render();
}
async function loadMailBody(id) {
  mailBodies[id] = { loading: true };
  try { mailBodies[id] = S.demo ? demoMailBody(id) : await post('/api/mail/message', { id }); }
  catch (e) { mailBodies[id] = { error: e.message }; }
  if (view === 'inbox') render();
}
function demoMailBody(id) {
  const t = { m1: 'Hi Matthias,\n\nThanks for sending this over. Can we move the kickoff to the week of the 16th? Legal wants one more look at the terms before we sign.\n\nBest,\nDana', m2: 'Your October statement is now available in online banking. Sign in to view it.', m3: 'Are you free around one on Thursday? Café Central again?\n\nTom' };
  return { text: t[id] || 'Demo mail.', truncated: false, files: id === 'm1' ? [{ name: 'Terms v3.pdf', size: 2048 }] : [] };
}
const mailLink = m => `https://mail.google.com/mail/u/${encodeURIComponent((S.inbox && S.inbox.account) || '0')}/#inbox/${m.threadId}`;
function inboxHtml() {
  const I = S.inbox, st = S.status.mail, now = Date.now();
  const f = { all: () => true, crm: m => !!m.crm, starred: m => m.starred, recent: m => now - m.at < 2 * 864e5 }[mailFilter];
  const list = I ? I.messages.filter(f) : [];
  const chips = [['all', 'All'], ['crm', 'From CRM'], ['starred', 'Starred'], ['recent', 'Last 2 days']];
  return `<div class="hd"><div><h1>Inbox</h1><div class="mu">${I ? `${I.unread} unread in your main inbox${I.messages.length < I.unread ? ` · showing the latest ${I.messages.length}` : ''}` : ''}</div></div>${pill()}</div>
    <div class="chips" style="margin-bottom:6px">${chips.map(([k, l]) => `<button class="chip ${mailFilter === k ? 'on' : ''}" data-mf="${k}">${l}</button>`).join('')}</div>
    ${!I ? `<p class="empty">${connected() ? (st && !st.ok ? '' : 'Loading your inbox…') : 'Connect Google in Settings to see your unread mail.'}</p>` : ''}
    ${st && !st.ok ? `<div class="errbox">${esc(st.message)}${I ? '<br>Showing the copy from ' + new Date(I.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.' : ''}</div>` : ''}
    ${I && !list.length ? '<p class="empty">Nothing here. Inbox zero for this filter.</p>' : ''}
    ${list.map(m => { const open = mailOpen.has(m.id), b = mailBodies[m.id]; return `<div class="mail ${open ? 'open' : ''}"><div class="mrow"><button class="mb" data-mopen="${esc(m.id)}" aria-expanded="${open}">
      <div class="l1"><b>${esc(m.from.name)}${m.crm ? `<span class="badge day" style="color:var(--ink)">CRM${m.crm.tier ? ' ' + esc(m.crm.tier.split(' ')[0]) : ''}</span>` : ''}${m.starred ? ' ★' : ''}</b><span>${mailTime(m.at)}</span></div>
      <div class="l2">${esc(m.subject)}</div><div class="l3">${esc(m.snippet)}</div></button>
      <button class="mt" data-mtask="${esc(m.id)}" aria-label="Make a task from this mail">+ Task</button></div>
      ${open ? `<div class="mexp">${!b || b.loading ? '<span class="muted">Loading the mail…</span>' : b.error ? `<div class="errbox" style="margin-top:0">${esc(b.error)}</div>`
        : `<div class="mbody">${linkify(b.text)}</div>${b.truncated ? '<div class="muted" style="font-size:12px;margin-top:6px">Shortened. Open the mail in Gmail for the rest.</div>' : ''}${b.files && b.files.length ? `<div class="muted" style="font-size:12px;margin-top:6px">Attachments: ${esc(b.files.map(f => f.name).join(', '))}</div>` : ''}`}
        <div class="mact"><a class="btn day" href="${esc(mailLink(m))}" target="_blank" rel="noopener">Open in Gmail</a><button class="btn" data-mopen="${esc(m.id)}">Close</button></div></div>` : ''}</div>`; }).join('')}
    <p class="muted" style="font-size:12px;margin:12px 2px 0">Your main (Primary) inbox only: social, promotions and updates are left out. Tap a mail to read it here, or open it in Gmail. Reading here does not mark it as read in Gmail. My Day only reads your mail.</p>`;
}

/* ----- more / history ----- */
function moreHtml() {
 return `<div class="layout-more"><div class="hd"><h1>More</h1><button class="pill layout-top-settings" data-act="to-settings">Settings ›</button></div><h2>Your apps</h2><div class="layout-more-grid"><a class="menu" href="${POCKET_CRM_URL}" target="_blank" rel="noopener" data-android="${esc(intentLink(POCKET_CRM_URL, POCKET_CRM_PACKAGE))}"><i>☎</i><span>Pocket CRM<small>Your contacts, people and next meetings</small></span></a>
<a class="menu" href="${LINKEDIN_URL}" target="_blank" rel="noopener" data-android="${esc(intentLink(LINKEDIN_URL, 'com.linkedin.android'))}"><i>in</i><span>LinkedIn<small>Opens the LinkedIn app</small></span></a>
<a class="menu" href="${RANKINGS_URL}" target="_blank" rel="noopener" data-android="${esc(intentLink(RANKINGS_URL, RANKINGS_PACKAGE))}"><i>🎾</i><span>Racket Rankings<small>Your tennis and padel results and rankings</small></span></a>
<a class="menu" href="${GYM_URL}" target="_blank" rel="noopener" data-android="${esc(intentLink(GYM_URL, GYM_PACKAGE))}"><i>🏋</i><span>Gym<small>Your workouts, programme and progress</small></span></a>
    <a class="menu" href="${GOLF_URL}" target="_blank" rel="noopener"><i>⛳</i><span>GolfCaddie<small>Golf rounds</small></span></a>
    <a class="menu" href="${LIBRARY_URL}" target="_blank" rel="noopener"><i>📚</i><span>Library<small>Books and reading</small></span></a>
    <a class="menu" href="${CALORIE_URL}" target="_blank" rel="noopener"><i>🍎</i><span>Calorie tracker<small>Food and nutrition</small></span></a>
<button class="menu" data-act="to-portfolio"><i>📈</i><span>Portfolio<small>${portfolioSubtitle()}</small></span></button></div><h2>Notion</h2><div class="card layout-more-group"><button class="menu" data-act="new-note-now"><i>＋</i><span>New meeting note<small>Creates it in your Notion Meetings database and opens it</small></span></button><a class="menu" href="${MEETINGS_DB_URL}" target="_blank" rel="noopener"><i>▤</i><span>Meetings database<small>Open in Notion</small></span></a><a class="menu" href="${TASKS_DB_URL}" target="_blank" rel="noopener"><i>☑</i><span>Task database<small>Open in Notion</small></span></a></div><h2>MyDay</h2><div class="card layout-more-group"><button class="menu" data-act="to-history"><i>↗</i><span>History<small>Mood over time and patterns</small></span></button><button class="menu" data-act="to-settings"><i>⚙</i><span>Settings<small>Connection, theme, backup</small></span></button></div></div>`;
}
function suppHistoryHtml(days) {
  const logged = days.filter(d => S.reviews[d]), list = suppList(), any = logged.some(d => suppsTaken(S.reviews[d]).length);
  if (!any) return '';
  const full = logged.filter(d => suppAll(S.reviews[d])).length;
  return `<div class="card"><h3>Supplements</h3><div class="kv num">${list.map(t => `<span class="k">${esc(t)}</span><b>${logged.filter(d => suppsTaken(S.reviews[d]).includes(t)).length} of ${logged.length} days</b>`).join('')}<span class="k">All of them</span><b>${full} of ${logged.length} days</b></div></div>`;
}
function insightHtml(days) {
  const rows = days.map(d => ({ d, r: S.reviews[d], h: S.health[d] })).filter(x => x.r && x.r.mood);
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const cmp = (label, yes, no, yl, nl) => (yes.length >= 4 && no.length >= 4)
    ? `<span class="k">${label}</span><b>${avg(yes.map(x => x.r.mood)).toFixed(1)} vs ${avg(no.map(x => x.r.mood)).toFixed(1)}</b><span class="k" style="grid-column:1/-1;font-size:12px;margin-top:-4px">average mood: ${yl} (${yes.length} days) vs ${nl} (${no.length} days)</span>` : '';
  const withSleep = rows.filter(x => x.h && x.h.sleepMinutes != null);
  const lines = [
    cmp('Sleep 7h or more', withSleep.filter(x => x.h.sleepMinutes >= 420), withSleep.filter(x => x.h.sleepMinutes < 420), '7h+ of sleep', 'less sleep'),
    cmp('Days with sport', rows.filter(x => isSport(x.r)), rows.filter(x => !isSport(x.r)), 'sport', 'no sport'),
    cmp('All supplements taken', rows.filter(x => suppAll(x.r)), rows.filter(x => !suppAll(x.r)), 'all taken', 'not all'),
    cmp('Days with alcohol', rows.filter(x => drank(x.r)), rows.filter(x => !drank(x.r)), 'alcohol', 'no alcohol'),
    cmp('Days with 6+ glasses of water', rows.filter(x => (x.r.water || 0) >= 6), rows.filter(x => (x.r.water || 0) < 6), '6+ glasses', 'less water'),
    cmp('Travel days', rows.filter(x => x.r.travel), rows.filter(x => !x.r.travel), 'travelling', 'at home'),
    cmp('Days ill or injured', rows.filter(x => x.r.ill), rows.filter(x => !x.r.ill), 'ill or injured', 'well'),
    cmp('Days with sex', rows.filter(x => x.r.sex), rows.filter(x => !x.r.sex), 'sex', 'none'),
    cmp('Days with 8,000+ steps', rows.filter(x => x.h && x.h.steps >= 8000), rows.filter(x => x.h && x.h.steps != null && x.h.steps < 8000), '8,000+ steps', 'fewer steps'),
  ].filter(Boolean);
  return `<div class="card"><h3>Patterns</h3>${lines.length ? `<div class="kv num">${lines.join('')}</div>` : `<p class="empty">Patterns show up once you have at least four logged days on each side of a comparison (sleep, sport, steps, alcohol, water). You have ${rows.length} mood entries in this period.</p>`}
    <p class="muted" style="font-size:12px;margin:10px 0 0">These are averages of your own entries, not proof that one thing causes the other.</p></div>`;
}
function sportHtml(days) {
  const counts = {};
  for (const d of days) for (const t of (S.reviews[d] || {}).tags || []) if (SPORT_TAGS.includes(t)) counts[t] = (counts[t] || 0) + 1;
  const total = days.filter(d => S.reviews[d] && isSport(S.reviews[d])).length;
  return `<div class="card"><h3>Sport</h3>${total ? `<div class="kv num">${SPORT_TAGS.filter(t => counts[t]).map(t => `<span class="k">${esc(t)}</span><b>${counts[t]}×</b>`).join('')}<span class="k">Days with sport</span><b>${total} of ${days.length}</b></div>` : '<p class="empty">Tag a day with Run, Walk, Gym, Golf, Tennis or Padel in the Review and it shows up here.</p>'}</div>`;
}
function moodChart(days) {
  const W = 340, H = 110, padL = 22, padB = 16, padT = 8, pw = W - padL - 6, ph = H - padB - padT;
  const x = i => padL + (days.length === 1 ? pw / 2 : (i / (days.length - 1)) * pw), y = v => padT + ph - ((v - 1) / 4) * ph;
  let svg = [1, 3, 5].map(v => `<line x1="${padL}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${padL - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('');
  let seg = [], path = '';
  const flush = () => { if (seg.length > 1) path += `<polyline points="${seg.join(' ')}" fill="none" stroke="var(--ink)" stroke-width="2"/>`; seg = []; };
  days.forEach((d, i) => { const m = (S.reviews[d] || {}).mood; if (m) seg.push(`${x(i).toFixed(1)},${y(m).toFixed(1)}`); else flush(); });
  flush();
  const dots = days.map((d, i) => { const m = (S.reviews[d] || {}).mood; return m ? `<circle cx="${x(i).toFixed(1)}" cy="${y(m).toFixed(1)}" r="3" fill="var(--ink)"/>` : ''; }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Mood over time">${svg}${path}${dots}</svg>`;
}
function historyHtml() {
  const t = today(), days = [];
  for (let i = histDays - 1; i >= 0; i--) days.push(addDays(t, -i));
  const logged = days.filter(d => S.reviews[d]);
  const list = [...logged].reverse().map(d => {
    const r = S.reviews[d], h = S.health[d] || {};
    const sub = [(r.tags || []).join(', '), r.energy ? `energy ${r.energy}/5` : '', h.sleepMinutes != null ? `slept ${dur(h.sleepMinutes)}` : '', h.steps != null ? `${fmt(h.steps)} steps` : '', (r.grateful || []).length ? `🙏 ${r.grateful.length}` : '', drinkTotal(r) ? `${drinkTotal(r)} drink${drinkTotal(r) === 1 ? '' : 's'}` : '', r.water ? `${litres(r.water)} L water` : '', r.travel ? 'travelling' : '', r.ill ? 'ill or injured' : ''].filter(Boolean).join(' · ');
    const text = (r.win || r.did || '').split('\n')[0];
    return `<button class="hrow" data-rev="${d}"><span class="em">${r.mood ? MOODS[r.mood - 1][0] : '•'}</span><span><span class="hd2">${shortDate(d)}</span><span class="sub">${esc(sub)}</span>${text ? `<span class="sub" style="color:var(--ink)">${esc(text.slice(0, 120))}</span>` : ''}</span></button>`;
  }).join('');
  return `<button class="back" data-act="to-more">‹ More</button><div class="hd"><h1>History</h1>${pill()}</div><div class="stack">
    <div class="seg">${[14, 30, 90].map(n => `<button data-hist="${n}" class="${histDays === n ? 'on' : ''}">${n} days</button>`).join('')}</div>
    <div class="card"><h3>Mood</h3>${moodChart(days)}<p class="muted" style="font-size:12px;margin:6px 0 0">${logged.length} of ${histDays} days logged. Gaps are days with no entry.</p></div>
    ${sportHtml(days)}
    ${suppHistoryHtml(days)}
    ${insightHtml(days)}
    <div class="card"><h3>Your days</h3>${list || '<p class="empty">Nothing logged yet. Try the Review tab tomorrow morning.</p>'}</div></div>`;
}

/* ----- review ----- */
function dateBar(date, prevAct, nextAct) {
  return `<div class="hd"><div style="display:flex;align-items:center;gap:6px">
    <button class="pill" data-act="${prevAct}" aria-label="Previous day">‹</button>
    <div><h1 style="font-size:19px">${dayLabel(date)}</h1><div class="mu">${longDate(date)}</div></div>
    <button class="pill" data-act="${nextAct}" aria-label="Next day">›</button></div>${pill()}</div>`;
}
function factsHtml(date) {
  const c = S.cache[date], done = (S.tasks && S.tasks.doneOn[date]) || [], h = S.health[date] || {};
  const timed = c ? c.events.filter(e => !e.allDay && !calHidden(e.calendar)) : [];
  const hb = [h.steps != null && `${fmt(h.steps)} steps`, h.sleepMinutes != null && `slept ${dur(h.sleepMinutes)} the night before`, h.restingHr != null && `resting HR ${Math.round(h.restingHr)}`].filter(Boolean);
  if (!timed.length && !done.length && !hb.length) return '';
  return `<div class="card facts"><h3>What the day looked like</h3>
    ${timed.length ? `<div class="muted" style="font-size:13px">Meetings</div><ul>${timed.map(e => `<li>${timeStr(e.start)} ${esc(e.title)}</li>`).join('')}</ul>` : ''}
    ${done.length ? `<div class="muted" style="font-size:13px">Tasks completed</div><ul>${done.map(t => `<li>${esc(t.title)}</li>`).join('')}</ul>` : ''}
    ${hb.length ? `<div class="muted" style="font-size:13px">Health</div><p style="margin:4px 0;font-size:14px">${hb.join(' · ')}</p>` : ''}
    ${timed.length || done.length ? `<button class="btn" style="margin-top:8px" data-act="fill-notes">Add meetings and tasks to my notes</button>` : ''}</div>`;
}
function suppCardHtml(date) {
  const r = S.reviews[date] || {}, list = suppList(), got = suppsTaken(r).filter(x => list.includes(x)).length, all = suppAll(r), st = suppStreak(date);
  return `<details class="card supps" id="suppDetails" ${suppOpen ? 'open' : ''}><summary class="suppsum"><span class="suppt"><b>Supplements</b> <span class="muted num">${got}/${list.length}${st >= 2 ? ` · 🔥 ${st}` : ''}</span></span><button class="btn suppall" data-supp-all="${all ? 'clear' : 'all'}">${all ? 'Clear all' : 'Took all'}</button><i class="layout-chevron">⌄</i></summary>
    <div class="chips suppbody">${list.map(t => `<button class="chip sup ${suppsTaken(r).includes(t) ? 'on' : ''}" data-supp="${esc(t)}" aria-pressed="${suppsTaken(r).includes(t)}">${esc(t)}</button>`).join('')}</div></details>`;
}
function reviewCaloriesHtml(date) {
  const intake = (S.intake || {})[date], burn = (S.health[date] || {}).caloriesOut;
  const hasIntake = intake && !intake.empty && Number.isFinite(intake.kcal) && intake.kcal >= 0;
  const hasBurn = Number.isFinite(burn) && burn >= 0;
  const estimate = hasIntake && intake.hasEstimate;
  const intakeText = hasIntake ? `${estimate ? '≈' : ''}${fmt(intake.kcal)}` : intake?.empty ? 'No entries' : 'Not available';
  return `<section class="card" id="reviewCalories" aria-label="Calories for the selected day">
    <h3>Calories${date === today() ? ' so far' : ''}</h3>
    <div class="vit num" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 0">
      <div><b>${intakeText}</b><span>${hasIntake ? 'kcal eaten' : 'Eaten'}</span></div>
      <div><b>${hasBurn ? fmt(burn) : 'Not available'}</b><span>${hasBurn ? 'kcal burned' : 'Burned'}</span></div>
    </div>
    ${estimate ? '<p class="muted" style="font-size:12px;margin:8px 0 0">Eaten includes estimates.</p>' : ''}
  </section>`;
}
function reviewHtml() {
  const r = S.reviews[reviewDate] || {}, tags = [...BASE_TAGS, ...S.tags];
  return `${dateBar(reviewDate, 'rprev', 'rnext')}<div class="stack">
    ${reviewCaloriesHtml(reviewDate)}
    <div class="card layout-review-core"><h3>How was the day?</h3>
      <div class="moods">${MOODS.map(([e, l], i) => `<button data-mood="${i + 1}" class="${r.mood === i + 1 ? 'on' : ''}" aria-label="${l}">${e}<small>${l}</small></button>`).join('')}</div>
      <span class="lbl2">Energy</span>
      <div class="scale">${[1, 2, 3, 4, 5].map(n => `<button data-energy="${n}" class="${r.energy === n ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="scalehint"><span>drained</span><span>full of energy</span></div>
      <span class="lbl2">What happened</span>
      <div class="fw"><textarea class="field" id="did" style="margin-top:0" placeholder="Meetings, workout, who you saw, anything worth remembering">${esc(r.did || '')}</textarea><button class="mic mic-in" type="button" data-mic="did" aria-label="Dictate" aria-pressed="false">🎤</button></div>
      <div class="micstat" id="micStat-did"></div>
      <span class="lbl2">Best moment or one win</span>
      <div class="fw one"><input class="field" id="win" style="margin-top:0" value="${esc(r.win || '')}" placeholder="Optional"><button class="mic mic-in" type="button" data-mic="win" aria-label="Dictate" aria-pressed="false">🎤</button></div><div class="micstat" id="micStat-win"></div>
      <div class="saved" id="saved">${r.updatedAt ? 'Saved ✓' : ''}</div></div>
    ${suppCardHtml(reviewDate)}
    <details class="card layout-review-details" id="reviewDetails" ${reviewDetailsOpen ? 'open' : ''}><summary><b>Details</b><span>Tags, sport, water & more <i class="layout-chevron">⌄</i></span></summary><div class="layout-details-body">      <span class="lblrow"><span class="lbl2">Sport</span>${infoHtml('sport', 'Completed activities select their sport automatically on the activity day. Plans and class calendar holds do not.')}</span>
      <div class="chips">${SPORT_TAGS.map(t => `<button class="chip ${(r.tags || []).includes(t) ? 'on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <span class="lbl2">What was it about?</span>
      <div class="chips">${tags.map(t => `<button class="chip ${(r.tags || []).includes(t) ? 'on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}<button class="chip" data-act="new-tag">+ tag</button></div>
      <span class="lbl2">Water, alcohol and other</span>
      ${trackHtml(reviewDate, true)}
</div></details>
    ${factsHtml(reviewDate)}
    ${r.updatedAt ? `<button class="btn" data-act="clear-review">Clear this day's review</button>` : ''}</div>`;
}
let saveTimer;
// One entry per day holds the review and the quick counters, so the day screen and the Review tab always agree.
function patchDay(date, patch) {
  const r = S.reviews[date] || (S.reviews[date] = {});
  Object.assign(r, patch, { updatedAt: Date.now() });
  const empty = !r.mood && !r.energy && !r.alcohol && !r.sex && !r.travel && !r.ill && !suppsTaken(r).length && !r.water && !drinkTotal(r) && !(r.tags || []).length && !(r.did || '').trim() && !(r.win || '').trim() && !r.readinessCheck && !(r.grateful || []).length;
  if (empty) delete S.reviews[date];
  save();
}
function patchReview(patch) {
  patchDay(reviewDate, patch);
  const el = $('saved'); if (el) el.textContent = 'Saved ✓';
}
function bump(date, key, by) {
  const r = S.reviews[date] || {};
  if (key === 'water') return patchDay(date, { water: Math.max(0, (r.water || 0) + by) });
  patchDay(date, { drinks: { ...(r.drinks || {}), [key]: Math.max(0, ((r.drinks || {})[key] || 0) + by) }, alcohol: true });
}
function setFlag(date, key, on) {
  const r = S.reviews[date] || {};
  if (key === 'alcohol' && !on && drinkTotal(r) > 0) { if (!confirm('Switch off alcohol and clear the drinks you counted?')) return false; return patchDay(date, { alcohol: false, drinks: {} }); }
  patchDay(date, { [key]: on });
}
const litres = n => (n * GLASS_ML / 1000).toFixed(2).replace(/\.?0+$/, '');
/** The day screen's box: one slim line when closed (with a quick +1 glass), the full counters when open. It edits the same day entry the Review tab shows. */
function trackCard(d) {
  const r = S.reviews[d] || {}, open = !!S.settings.trackOpen, w = r.water || 0, n = drinkTotal(r);
  const lk = lockedNow(), sum = [w ? `💧 ${w}` : '', !lk && n ? `🍺 ${n}` : '', !lk && r.travel ? '✈ travelling' : '', !lk && r.ill ? '🤒 ill or injured' : ''].filter(Boolean).join(' · ') || 'Water, alcohol, travel, ill';
  return `<div class="card track"><div class="thead"><button class="tog" data-act="track-toggle" aria-expanded="${open}"><span>${d === today() ? '' : `<b>${esc(shortDate(d))}</b> · `}${esc(sum)}</span><i>${open ? '▴' : '▾'}</i></button>${open ? '' : `<button class="sm" data-cnt data-date="${d}" data-key="water" data-by="1" aria-label="Add a glass of water">+💧</button>`}</div>${open ? `<div style="margin-top:8px">${trackHtml(d, false)}</div>` : ''}</div>`;
}
/** Water counter, drink counters (only while "drinking alcohol" is ticked), travel and illness. Shared by the day screen and Review. */
function trackHtml(date, withSex, locked = lockedNow()) {
  const r = S.reviews[date] || {}, w = r.water || 0, tick = (k, label) => `<label class="tick"><input type="checkbox" data-flag="${k}" data-date="${date}" ${r[k] ? 'checked' : ''}> ${label}</label>`;
  return `<div class="cnt"><button class="big" data-cnt data-date="${date}" data-key="water" data-by="1" aria-label="Add a glass of water"><span>💧 Water</span><b class="num">${w}</b><small>${w ? `${w === 1 ? 'glass' : 'glasses'} · ${litres(w)} L` : 'tap to add a glass'}</small></button>${w ? `<button class="sm" data-cnt data-date="${date}" data-key="water" data-by="-1" aria-label="Remove a glass">−</button>` : ''}</div>
    ${locked ? '<button class="btn" data-act="lock-unlock" style="margin-top:8px">🔒 Unlock for alcohol, travel and illness</button>' : ''}${locked ? '' : tick('alcohol', 'Drinking alcohol')}
    ${!locked && drank(r) ? DRINKS.map(([k, l]) => { const n = (r.drinks || {})[k] || 0; return `<div class="drow"><span>${l}</span><button class="sm" data-cnt data-date="${date}" data-key="${k}" data-by="-1" ${n ? '' : 'disabled'} aria-label="One less ${l}">−</button><b class="num">${n}</b><button class="sm" data-cnt data-date="${date}" data-key="${k}" data-by="1" aria-label="One more ${l}">+</button></div>`; }).join('') + `<div class="muted" style="font-size:12px;margin:2px 2px 6px">${drinkTotal(r)} drink${drinkTotal(r) === 1 ? '' : 's'} in total</div>` : ''}
    ${locked ? '' : `<div class="tickgrid">${tick('travel', 'Travelling')}${tick('ill', 'Ill or injured')}${withSex ? tick('sex', 'Had sex') : ''}</div>`}`;
}
function bindReview(root) {
  root.querySelectorAll('[data-mood]').forEach(b => b.onclick = () => { const v = +b.dataset.mood, cur = (S.reviews[reviewDate] || {}).mood; patchReview({ mood: cur === v ? null : v }); render(); });
  root.querySelectorAll('[data-energy]').forEach(b => b.onclick = () => { const v = +b.dataset.energy, cur = (S.reviews[reviewDate] || {}).energy; patchReview({ energy: cur === v ? null : v }); render(); });
  root.querySelectorAll('[data-supp]').forEach(b => b.onclick = () => { const t = b.dataset.supp, cur = suppsTaken(S.reviews[reviewDate]); patchReview({ supps: cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t] }); render(); });
  root.querySelectorAll('[data-supp-all]').forEach(b => b.onclick = () => { patchReview({ supps: b.dataset.suppAll === 'all' ? [...suppList()] : [] }); render(); });
  root.querySelectorAll('[data-tag]').forEach(b => b.onclick = () => {
    const t = b.dataset.tag, cur = (S.reviews[reviewDate] || {}).tags || [];if((S.reviews[reviewDate]?.sportsAutoTags||[]).includes(t))return toast('Selected from a completed activity. Change its completion in Sports to undo.');
    patchReview({ tags: cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t] }); render();
  });
  const typed = (id, key) => { const el = $(id); if (!el) return; el.oninput = () => { clearTimeout(saveTimer); $('saved').textContent = 'Saving…'; saveTimer = setTimeout(() => patchReview({ [key]: el.value }), 400); }; el.onblur = () => { clearTimeout(saveTimer); patchReview({ [key]: el.value }); }; };
  typed('did', 'did'); typed('win', 'win');
  root.querySelectorAll('[data-mic]').forEach(b => b.onclick = () => micStart(b.dataset.mic));
  micUi(mic.on ? 'Listening…' : '');
}

/* ----- portfolio (prices from CoinMarketCap; amounts stay on this phone) ----- */
const DEMO_COINS = { BTC: [1, 'Bitcoin', 64000, -0.4, 1], ETH: [1027, 'Ethereum', 3100, 1.1, 2], SOL: [5426, 'Solana', 145, 2.3, 5], DOGE: [74, 'Dogecoin', 0.12, -1.2, 9] };
async function cryptoPost(path, body) {
  if (!S.demo) return post(path, body);
  if (path.endsWith('/search')) return { results: Object.fromEntries(body.symbols.map(sy => [sy, DEMO_COINS[sy] ? [{ id: DEMO_COINS[sy][0], name: DEMO_COINS[sy][1], symbol: sy, rank: DEMO_COINS[sy][4], chain: '' }] : []])) };
  const quotes = {};
  for (const [sy, c] of Object.entries(DEMO_COINS)) if (body.ids.includes(c[0])) quotes[c[0]] = { symbol: sy, name: c[1], price: c[2], change24h: c[3] };
  return { at: Date.now(), quotes };
}
const usd = (v, dp = 2) => '$' + v.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
function fmtPrice(p) {
  if (p >= 1000) return usd(p, 2); if (p >= 10) return usd(p, 2); if (p >= 1) return usd(p, 4);
  return '$' + p.toFixed(Math.min(10, Math.max(4, 2 - Math.floor(Math.log10(p)))));
}
function fmtAmt(a) { return a >= 1e6 ? (a / 1e6).toFixed(2) + 'M' : a.toLocaleString(undefined, { maximumFractionDigits: a < 1 ? 8 : a < 1000 ? 4 : 2 }); }
function parseAmount(str) {
  const m = /^\s*([0-9][0-9,]*\.?[0-9]*|\.[0-9]+)\s*([kKmMbB]?)\s*$/.exec(String(str));
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, '')) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()] || 1);
  return isFinite(n) && n > 0 ? n : null;
}
const hidden = txt => (S.settings.hideBalances ? '•••••' : txt);
function portfolioRows() {
  return S.crypto.holdings.map(h => {
    const q = S.crypto.quotes[h.id], price = q ? q.price : null, value = price != null ? price * h.amount : null;
    const change = q && q.change24h != null ? q.change24h : null;
    const prev = value != null && change != null ? value / (1 + change / 100) : value;
    return { h, price, value, change, delta: value != null ? value - prev : 0 };
  }).sort((a, b) => (b.value || 0) - (a.value || 0));
}
function portfolioTotals() {
  const rows = portfolioRows(), total = rows.reduce((a, r) => a + (r.value || 0), 0), delta = rows.reduce((a, r) => a + r.delta, 0);
  return { rows, total, delta, pct: total - delta > 0 ? delta / (total - delta) * 100 : 0, priced: rows.filter(r => r.value != null).length };
}
const chg = (c, arrow = true) => c == null ? '' : `<span class="${c < 0 ? 'down' : c > 0 ? 'up' : ''}">${arrow ? (c < 0 ? '▼ ' : c > 0 ? '▲ ' : '') : (c > 0 ? '+' : c < 0 ? '−' : '')}${Math.abs(c).toFixed(2)}%</span>`;
function portfolioLine() {
  if (!S.crypto.holdings.length || !S.crypto.at || lockedNow()) return '';
  const t = portfolioTotals();
  return `<button class="pline" data-act="to-portfolio">Portfolio <b>${hidden(usd(t.total, 0))}</b> · ${chg(t.pct, false)} in 24 h</button>`;
}
function portfolioSubtitle() {
  if (!S.crypto.holdings.length) return 'Add your coins to see their value';
  if (!S.crypto.at) return `${S.crypto.holdings.length} coins`;
  const t = portfolioTotals(); return `${hidden(usd(t.total, 0))} · ${t.pct < 0 ? '−' : '+'}${Math.abs(t.pct).toFixed(1)}% in 24 h`;
}
let cryptoLoading = false;
async function loadPrices(force) {
  if (!S.crypto.holdings.length || (!connected() && !S.demo)) return;
  if (cryptoLoading || (!force && S.crypto.at && Date.now() - S.crypto.at < 60 * 1000)) return;
  cryptoLoading = true; if (view === 'portfolio') render();
  try {
    const r = await cryptoPost('/api/crypto/quotes', { ids: S.crypto.holdings.map(h => h.id) });
    S.crypto.quotes = r.quotes; S.crypto.at = r.at; S.status.crypto = { at: Date.now(), ok: true, message: '' };
  } catch (e) { S.status.crypto = { at: Date.now(), ok: false, message: e.message }; }
  cryptoLoading = false; save(); renderAfterRefresh();
}
function portfolioHtml() {
  const t = portfolioTotals(), st = S.status.crypto, up = t.delta >= 0, n = S.crypto.holdings.length;
  const missing = t.rows.filter(r => r.value == null).length;
  return `<button class="back" data-act="to-more">‹ More</button>
    <div class="hd"><div><h1>Portfolio</h1><div class="mu">Prices from CoinMarketCap${S.crypto.at ? ` · updated ${new Date(S.crypto.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}</div></div>
      <span class="pills"><button class="pill" data-act="crypto-hide">${S.settings.hideBalances ? 'Show amounts' : 'Hide amounts'}</button><button class="pill" data-act="crypto-refresh">${cryptoLoading ? 'Updating…' : 'Refresh'}</button></span></div>
    <div class="stack">
    ${n ? `<div class="card"><div class="mu">Total value</div><div class="tot num">${hidden(usd(t.total))}</div>
      <div class="num" style="font-size:14px">${S.crypto.at ? `<span class="${up ? 'up' : 'down'}">${hidden(`${up ? '+' : '−'}${usd(Math.abs(t.delta))}`)} · ${up ? '▲' : '▼'} ${Math.abs(t.pct).toFixed(2)}%</span> <span class="muted">in 24 h</span>` : '<span class="muted">Prices not loaded yet.</span>'}</div></div>` : ''}
    <div class="card">${n ? t.rows.map(r => `<button class="prow" data-hold="${r.h.id}"><span><span class="sym">${esc(r.h.symbol)}</span><small>${esc(r.h.name || '')}</small></span>
        <span class="r num">${r.price != null ? fmtPrice(r.price) : '—'}<small>${chg(r.change)}</small></span>
        <span class="r num">${r.value != null ? hidden(usd(r.value)) : '—'}<small>${hidden(fmtAmt(r.h.amount))} ${esc(r.h.symbol)}</small></span></button>`).join('')
      : '<p class="empty">No coins yet. Add one by ticker, or paste your whole list at once.</p>'}
      <div class="row" style="margin-top:10px"><button class="btn day" data-act="crypto-add">+ Add coin</button><button class="btn" data-act="crypto-paste">Paste a list</button></div></div>
    ${st && !st.ok ? `<div class="errbox">${esc(st.message)}${S.crypto.at ? '<br>Showing prices from ' + new Date(S.crypto.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.' : ''}</div>` : ''}
    ${missing && S.crypto.at && !(st && !st.ok) ? `<div class="errbox">${missing} coin${missing > 1 ? 's have' : ' has'} no price from CoinMarketCap. Tap ${missing > 1 ? 'one' : 'it'} to check it is the right coin.</div>` : ''}
    <p class="muted" style="font-size:12px;margin:4px 2px 0">The amounts are what you enter here and stay on this phone. Prices are informational and refresh about once a minute while you look.</p></div>`;
}
function coinLabel(c) { return `${c.name} (${c.symbol})${c.rank ? ` · rank ${c.rank}` : ' · unranked'}${c.chain ? ` · on ${c.chain}` : ''}`; }
function addHolding(coin, amount) {
  const ex = S.crypto.holdings.find(h => h.id === coin.id);
  if (ex) ex.amount = amount; else S.crypto.holdings.push({ id: coin.id, symbol: coin.symbol, name: coin.name, amount });
}
function openAddHolding() {
  let found = [];
  openSheet(`<h2>Add a coin</h2><p class="muted" style="margin:2px 0 4px">Type the ticker, then pick the right coin. Some tickers belong to several coins.</p>
    <div class="row"><input class="field" id="cTicker" placeholder="Ticker, for example HYPE" autocapitalize="characters" autofocus><button class="btn" id="cFind" style="margin-top:8px">Find</button></div>
    <div id="cPick"></div>
    <div class="row" style="margin-top:16px"><button class="btn day" id="cSave" disabled>Add coin</button><button class="btn" id="cCancel">Cancel</button></div>`);
  $('cCancel').onclick = closeSheet;
  const find = async () => {
    const sym = $('cTicker').value.trim().toUpperCase(); if (!/^[A-Z0-9]{1,12}$/.test(sym)) return toast('Enter a ticker, letters and numbers only.');
    $('cPick').innerHTML = '<p class="muted">Looking it up…</p>';
    try {
      found = (await cryptoPost('/api/crypto/search', { symbols: [sym] })).results[sym] || [];
      $('cPick').innerHTML = found.length ? `<span class="lbl2">Which coin?</span><select class="field" id="cSel" style="margin-top:0">${found.map((c, i) => `<option value="${i}">${esc(coinLabel(c))}</option>`).join('')}</select>
        <span class="lbl2">How many do you hold?</span><input class="field" id="cAmt" inputmode="decimal" placeholder="For example 169.5 or 17.99M" style="margin-top:0">` : '<div class="errbox">CoinMarketCap has no active coin with that ticker.</div>';
      $('cSave').disabled = !found.length;
    } catch (e) { $('cPick').innerHTML = `<div class="errbox">${esc(e.message)}</div>`; }
  };
  $('cFind').onclick = find; $('cTicker').onkeydown = e => { if (e.key === 'Enter') find(); };
  $('cSave').onclick = () => {
    const amt = parseAmount($('cAmt') ? $('cAmt').value : ''); if (amt == null) return toast('Enter how many you hold, as a number.');
    const coin = found[+$('cSel').value], ex = S.crypto.holdings.find(h => h.id === coin.id);
    if (ex && !confirm(`${coin.symbol} is already in your portfolio with ${fmtAmt(ex.amount)}. Replace that with ${fmtAmt(amt)}?`)) return;
    addHolding(coin, amt); save(); closeSheet(); render(); loadPrices(true); toast(ex ? 'Amount updated' : 'Coin added');
  };
}
function openPasteHoldings() {
  openSheet(`<h2>Paste your coins</h2><p class="muted" style="margin:2px 0 4px">One per line: ticker, then the amount. For example <b>HYPE 169.5</b>. Amounts like 17.99M or 5k work too.</p>
    <textarea class="field" id="pText" placeholder="HYPE 169.5&#10;BTC 0.00001943"></textarea>
    <div id="pReview"></div>
    <div class="row" style="margin-top:16px"><button class="btn day" id="pLook">Look up</button><button class="btn" id="pCancel">Cancel</button></div>`);
  $('pCancel').onclick = closeSheet;
  let items = [];
  $('pLook').onclick = async () => {
    if (items.length) { // second tap: save the reviewed list
      const picked = items.filter(it => it.coins.length).map(it => ({ coin: it.coins[+($(`pSel${it.i}`) ? $(`pSel${it.i}`).value : 0)], amount: it.amount }));
      picked.forEach(x => addHolding(x.coin, x.amount)); save(); closeSheet(); render(); loadPrices(true); return toast(`${picked.length} coin${picked.length === 1 ? '' : 's'} added or updated`);
    }
    const sums = {}, bad = [];
    for (const line of $('pText').value.split('\n').map(l => l.trim()).filter(Boolean)) {
      const m = /^([A-Za-z0-9]{1,12})[\s:=,\t]+(.+)$/.exec(line), amt = m ? parseAmount(m[2]) : null;
      if (!m || amt == null) bad.push(line); else sums[m[1].toUpperCase()] = (sums[m[1].toUpperCase()] || 0) + amt;
    }
    const symbols = Object.keys(sums); if (!symbols.length) return toast('Nothing to look up. Use one line per coin, like HYPE 169.5');
    $('pLook').disabled = true; $('pReview').innerHTML = '<p class="muted">Looking them up…</p>';
    try {
      const res = (await cryptoPost('/api/crypto/search', { symbols: symbols.slice(0, 30) })).results;
      items = symbols.map((sy, i) => ({ i, sy, amount: sums[sy], coins: res[sy] || [] }));
      $('pReview').innerHTML = `<span class="lbl2">Check each coin, then add. A coin you already hold gets the new amount.</span>${items.map(it => it.coins.length
        ? `<div class="card" style="margin-top:6px;padding:10px 12px"><b>${esc(it.sy)}</b> · <span class="muted">${esc(fmtAmt(it.amount))}</span><select class="field" id="pSel${it.i}" style="margin-top:6px">${it.coins.map((c, k) => `<option value="${k}">${esc(coinLabel(c))}</option>`).join('')}</select></div>`
        : `<div class="errbox"><b>${esc(it.sy)}</b>: no active coin with that ticker, skipped.</div>`).join('')}
        ${bad.length ? `<div class="errbox">Could not read: ${esc(bad.join(' | '))}</div>` : ''}`;
      $('pLook').textContent = `Add ${items.filter(it => it.coins.length).length} coins`; $('pLook').disabled = !items.some(it => it.coins.length);
    } catch (e) { items = []; $('pLook').disabled = false; $('pReview').innerHTML = `<div class="errbox">${esc(e.message)}</div>`; }
  };
}
function openHolding(id) {
  const h = S.crypto.holdings.find(x => x.id === id); if (!h) return;
  openSheet(`<h2>${esc(h.name || h.symbol)} (${esc(h.symbol)})</h2><p class="muted" style="margin:2px 0 4px">CoinMarketCap id ${h.id}. If the price looks wrong, remove it and add the right coin.</p>
    <span class="lbl2">Amount you hold</span><input class="field" id="hAmt" inputmode="decimal" value="${h.amount}" style="margin-top:0">
    <div class="row" style="margin-top:16px"><button class="btn day" id="hSave">Save</button><button class="btn" id="hDel">Remove</button><button class="btn" id="hCancel">Cancel</button></div>`);
  $('hCancel').onclick = closeSheet;
  $('hSave').onclick = () => { const a = parseAmount($('hAmt').value); if (a == null) return toast('Enter the amount as a number.'); h.amount = a; save(); closeSheet(); render(); };
  $('hDel').onclick = () => { if (!confirm(`Remove ${h.symbol} from your portfolio?`)) return; S.crypto.holdings = S.crypto.holdings.filter(x => x.id !== id); delete S.crypto.quotes[id]; save(); closeSheet(); render(); };
}

/* ----- settings ----- */
function settingsHtml() {
  const st = S.status, fmtAt = a => new Date(a).toLocaleString();
  const row = (label, s) => s ? `<div class="${s.ok ? 'okbox' : 'errbox'}"><b>${label}</b> ${fmtAt(s.at)}: ${s.ok ? 'OK' : ''}${s.message ? '<br>' + esc(s.message).replace(/\n/g, '<br>') : ''}</div>` : '';
  return `<button class="back" data-act="to-more">‹ More</button><div class="hd"><h1>Settings</h1></div><div class="stack set">
    <div class="chips setjump">${SECTIONS.map(([i, t]) => `<button class="chip" data-jump="sec-${i}">${t}</button>`).join('')}</div>
    ${secOpenTag('connection', 'Connection')}
      <p class="muted">The same Worker as Calorie tracker. ${infoHtml('conn', 'Calendar, Gmail and tasks come through it. Sleep and heart-rate figures use the Google Health connection you made in Calorie tracker.')}</p>
      <label class="lbl2" for="baseUrl">Worker address</label>
      <input class="field" style="margin-top:0" id="baseUrl" inputmode="url" autocapitalize="off" value="${esc(S.settings.baseUrl)}" placeholder="https://calorie-tracker.yourname.workers.dev">
      <label class="lbl2" for="appKey">App key</label>
      <input class="field" style="margin-top:0" id="appKey" type="password" autocomplete="off" value="${esc(S.settings.appKey)}" placeholder="paste your app key">
      <div class="row" style="margin-top:12px;flex-wrap:wrap">
        <button class="btn day" data-act="save-conn">Save</button>
        <button class="btn" data-act="connect">Connect Google (Calendar and Gmail)</button>
        <button class="btn" data-act="check">Check connection</button>
        <button class="btn" data-act="sync-all">Refresh everything</button>
      </div>
      <div id="checkOut"></div>
      ${row('Calendar', st.cal)}${row('Tasks', st.tasks)}${row('Mail', st.mail)}${row('Health', st.health)}
      <h3 style="margin-top:18px">Food intake (from Calorie tracker)</h3>
      <p class="muted">The separate intake service. The read key below can only read daily totals; it cannot write, and it never carries meals or photos.</p>
      <label class="lbl2" for="intakeUrl">Intake service address</label>
      <input class="field" style="margin-top:0" id="intakeUrl" inputmode="url" autocapitalize="off" value="${esc(S.settings.intakeUrl || '')}" placeholder="https://your-intake-service.workers.dev">
      <label class="lbl2" for="intakeKey">Intake read key</label>
      <input class="field" style="margin-top:0" id="intakeKey" type="password" autocomplete="off" value="${esc(S.settings.intakeKey || '')}" placeholder="paste your intake read key">
      <p class="muted" style="font-size:13px">Use Save above after changing these fields.</p>
      <button class="btn" data-act="intake-refresh">Refresh intake</button>
      <p class="muted" id="intakeStatus" role="status" style="font-size:13px">${esc(intakeStatus)}</p></div></details>
    ${secOpenTag('display', 'Display')}
      <span class="lbl2" style="margin-top:0">Theme</span>
      <div class="seg">${[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match phone']].map(([k, l]) => `<button data-theme-set="${k}" class="${S.settings.theme === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span class="lbl2">Week strip on the Day tab</span>
      <div class="seg">${[[7, '7 days'], [5, 'Mon to Fri']].map(([k, l]) => `<button data-week-set="${k}" class="${S.settings.weekDays === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted" style="font-size:12px;margin-top:4px">${infoHtml('week', 'Swipe left or right on the Day tab to move between days. A weekend day always shows the full week.')}</p></div></details>
    ${secOpenTag('calendars', 'Calendars')}
      <p class="muted" style="margin-top:0">Choose which Google calendars My Day shows. Hidden calendars stay untouched in Google Calendar; this only changes this phone. New calendars appear here after a refresh.</p>
      <div class="chips">${calNames().length ? calNames().map(n => `<button class="chip ${calHidden(n) ? '' : 'on'}" data-cal="${esc(n)}">${esc(n)}${calHidden(n) ? ' ✕' : ''}</button>`).join('') : '<span class="muted">No calendars loaded yet. Use Refresh everything in Connection first.</span>'}</div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">Tap a calendar to show or hide it.</p></div></details>
    ${sharedSettingsHtml()}
    ${secOpenTag('alarm', 'Alarm')}
      <p class="muted">One-tap wake-up times on the Day tab. ${infoHtml('alarm', 'A tap opens the \u201cMyDay Alarm\u201d app on this phone with only the time. You confirm the date and time there, and it rings even offline. MyDay never sets or cancels an alarm itself and cannot see whether one is set, so it says \u201cOpened alarm app\u201d, never \u201carmed\u201d.')}</p>
      <p class="muted" style="font-size:12px;margin:0 0 10px">Needs the MyDay Alarm app on your Android phone. If it is missing, MyDay says nothing was set and you can use the Clock app.</p>
      <p class="muted" style="font-size:12px;margin:0 0 10px" id="alarmPairNote">${isPaired() ? '<b>Paired.</b> A tap sets the wake-up directly and the alarm app sends a notification. The key stays on this phone.' : 'Not paired. A tap opens the alarm app, where you confirm. To skip that, open MyDay Alarm and tap “Pair with MyDay”.'}</p>
      ${isPaired() ? '<div class="row" style="margin:0 0 10px"><button class="btn" data-act="alarm-unpair">Forget pairing</button></div>' : ''}
      <span class="lbl2">Quick times on the Day tab</span>
      <div class="row" style="margin-top:0;flex-wrap:wrap">${[0, 1, 2].map(i => `<input class="field" style="width:96px;margin-top:0" type="time" id="alarmT${i}" value="${esc(alarmTimes()[i])}">`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="btn day" data-act="alarm-save">Save</button></div></div></details>
    ${secOpenTag('tags', 'Your tags')}
      <p class="muted">Quick tags in the Review. ${infoHtml('tags', 'Add your own from the Review tab; tap one of yours here to remove it.')}</p>
      <div class="chips">${[...SPORT_TAGS, ...BASE_TAGS].map(t => `<span class="chip">${esc(t)}</span>`).join('')}${S.tags.map(t => `<button class="chip on" data-tagdel="${esc(t)}">${esc(t)} ✕</button>`).join('')}</div></div></details>
    ${secOpenTag('supps', 'Your supplements')}
      <p class="muted">The list on the Review tab. ${infoHtml('supps', 'Tap one to remove it from the list; the days you already ticked keep it.')}</p>
      <div class="chips">${suppList().map(t => `<button class="chip on" data-suppdel="${esc(t)}">${esc(t)} ✕</button>`).join('')}<button class="chip" data-act="supp-add">+ add</button></div></div></details>
    ${secOpenTag('dictation', 'Dictation')}
      <label class="lbl2" for="dictLang" style="margin-top:0">Language you speak</label>
      <select class="field" style="margin-top:0" id="dictLang">${DICT_LANGS.map(([v, l]) => `<option value="${v}" ${(S.settings.dictLang || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <p class="muted" style="font-size:12px;margin:6px 0 0">The 🎤 button on the Review turns your voice into text. Chrome sends the audio to Google to do this; My Day keeps only the text. ${SpeechRec ? '' : '<b>This browser does not support it.</b>'}</p></div></details>
    ${lockSettingsHtml()}
    ${secOpenTag('backup', 'Shared backup (Notion)')}
      <p class="muted">Backs up by itself once a day. ${infoHtml('sb', 'Saves My Day, and your other apps, into the Notion database <b>App backups</b> through your Pocket CRM service.')}</p>
      <label class="lbl2" for="sbUrl">Pocket CRM address</label>
      <input class="field" style="margin-top:0" id="sbUrl" inputmode="url" autocapitalize="off" value="${esc(SharedBackup.url())}">
      <label class="lbl2" for="sbTok">Pocket CRM access token</label>
      <input class="field" style="margin-top:0" id="sbTok" type="password" autocomplete="off" value="${esc(SharedBackup.token())}" placeholder="the same token as in Pocket CRM">
      <label class="tick"><input type="checkbox" id="sbHold" ${S.settings.backupHoldings ? 'checked' : ''}> Include my portfolio amounts</label>
      <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn day" data-act="sb-save">Back up now</button><button class="btn" data-act="sb-restore">Restore My Day</button><button class="btn" data-act="sb-refresh">Check</button></div>
      ${sbMsg ? `<div class="${sbMsg.ok ? 'okbox' : 'errbox'}" style="margin-top:10px">${esc(sbMsg.text)}</div>` : ''}
      ${SharedBackup.configured() ? `<div class="kv" style="margin-top:10px">${Object.entries(SharedBackup.NAMES).map(([k, n]) => { const b = (sbList || []).find(x => x.app === k); const old = b && Date.now() - new Date(b.at).getTime() > 7 * 864e5; return `<span class="k">${n}</span><span style="${old || !b ? 'color:var(--warn)' : ''}">${sbList ? (b ? `${esc(SharedBackup.ago(b.at))} · ${b.size_kb} KB${b.device ? ' · ' + esc(b.device) : ''}` : 'no backup yet') : '…'}</span>`; }).join('')}</div><p class="muted" style="font-size:12px;margin:8px 0 0">Racket Rankings and Pocket CRM back themselves up from their own Settings or Data page. Restoring only adds what is missing or newer here; it never deletes.</p>` : ''}</div></details>
    ${secOpenTag('data', 'Your data')}
      <p class="muted">Reviews and prep notes live on this device only. Export a backup now and then.</p>
      <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="export">Export backup</button><button class="btn" data-act="import">Import backup</button>
      ${S.demo ? `<button class="btn" data-act="demo-off">Remove demo data</button>` : `<button class="btn" data-act="demo-on">Load demo data</button>`}</div>
      <input type="file" id="importFile" accept="application/json" hidden></div></details>
    ${secOpenTag('about', 'About')}
      <p class="muted">Build <b>${BUILD}</b> · <a href="privacy.html">Privacy policy</a></p>
      <button class="btn" data-act="force">Force refresh app</button>
      <p class="muted" style="font-size:12px">${infoHtml('force', 'Clears cached files and reloads. Your reviews are not touched.')}</p></div></details></div>`;
}

/* ---------- sheets ---------- */
function openSheet(html) {
  $('overlay').innerHTML = `<div class="scrim" id="scrim"><div class="sheet" role="dialog">${html}</div></div>`;
  $('scrim').onclick = e => { if (e.target.id === 'scrim') closeSheet(); };
}
function closeSheet() { if (mic.on && mic.key === 'qa') micStop(); $('overlay').innerHTML = ''; }
function findEvent(key) {
  for (const d of [viewDate,...agendaDates().filter(d=>d!==viewDate)]) { const e = mergeSharedCalendar(d)?.events.find(x => evKey(x) === key); if (e) return e; }
  return null;
}
const RESP = { accepted: '✓', declined: '✗', tentative: '?', needsAction: '·' };
const crmCache = {}, crmPending = {}, mailCache = {};

function openEvent(key) {
  const e = findEvent(key); if (!e) return;
  const mins = (Date.parse(e.end) - Date.parse(e.start)) / 6e4, people = e.attendees.filter(a => !a.self);
  openSheet(`<h2>${esc(e.title)}</h2>
    <p class="muted" style="margin:2px 0 10px">${e.allDay ? 'All day' : `${shortDate(ymd(new Date(e.start)))} · ${timeStr(e.start)} to ${timeStr(e.end)} (${dur(mins)})`}${e.calendar ? ' · ' + esc(e.calendar) : ''}</p>
    <div class="row" style="flex-wrap:wrap">${e.video ? `<a class="btn day" href="${esc(e.video)}" target="_blank" rel="noopener">Join call</a>` : ''}<button class="btn" id="mnBtn">New meeting note</button>${e.link ? `<a class="btn" href="${esc(e.link)}" target="_blank" rel="noopener">Open in Calendar</a>` : ''}</div>
    ${e.location ? `<span class="lbl2">Where</span><div>${linkify(e.location)}</div>` : ''}
    ${e.organizer ? `<span class="lbl2">Organiser</span><div>${esc(e.organizer)}</div>` : ''}
    ${people.length ? `<span class="lbl2">Who (${e.attendeeCount})</span>${people.map(a => `<div class="people"><span class="r">${RESP[a.response] || '·'}</span>${esc(a.name)}${a.organizer ? ' · organiser' : ''}${a.optional ? ' · optional' : ''}</div>`).join('')}${e.attendeeCount > e.attendees.length ? `<div class="muted" style="font-size:12px">and ${e.attendeeCount - e.attendees.length} more</div>` : ''}<div class="muted" style="font-size:12px">✓ yes · ? maybe · ✗ no · · no reply</div>` : ''}
    ${e.description ? `<span class="lbl2">Description</span><div class="desc">${linkify(e.description)}</div>` : ''}
    ${garminForEvent(e)?`<span class="lbl2">Garmin</span><div>⌚ ${esc(garminLine(garminForEvent(e)))}</div>`:''}
    <div id="crm"></div><div id="mails"></div>
    <span class="lbl2">Your prep notes (kept on this phone)</span>
    <textarea class="field" style="margin-top:0" id="prep" placeholder="What do you want out of this? Questions to ask, numbers to have ready.">${esc(S.prep[key] || '')}</textarea>
    <div class="row" style="margin-top:14px"><button class="btn day" id="prepDone">Done</button></div>`);
  const store = () => { const v = $('prep').value.trim(); if (v) S.prep[key] = v; else delete S.prep[key]; save(); };
  $('prep').onblur = store;
  $('prepDone').onclick = () => { store(); closeSheet(); };
  $('mnBtn').onclick = async () => {
    let ids = [];
    try { const r = crmCache[key] || await crmPending[key]; ids = (r ? r.people : []).map(p => p.id); } catch { /* note is still created, just without attendees */ }
    startMeetingNote({ title: e.title, start: e.start, end: e.end, attendees: ids });
  };
  if(e.source!=='shared-google'){loadBrief(e, key); loadThreads(e, key);}
}

/* ---- CRM context for the people in a meeting (Notion People database, read only) ---- */
function crmHtml(r, e) {
  const people = r.people.map(p => {
    const last = p.lastContacted || p.latestInteraction || p.latestMeeting;
    const bits = [p.role, p.company].filter(Boolean).join(' · ');
    const flag = /overdue/i.test(p.followStatus) ? '<span class="badge">follow-up overdue</span>' : /this week/i.test(p.followStatus) ? '<span class="badge day">follow-up due this week</span>' : '';
    return `<div class="card" style="margin-top:8px;padding:12px">
      <div><b><a href="${esc(p.url)}" target="_blank" rel="noopener" style="color:inherit">${esc(p.name || 'Unnamed')}</a></b>${p.tier ? `<span class="badge day">${esc(p.tier.split(' ')[0])}</span>` : ''}${flag}</div>
      ${bits ? `<div class="muted" style="font-size:13px">${esc(bits)}</div>` : ''}
      <div class="muted" style="font-size:13px">${last ? `Last contact ${ago(last)}` : 'No contact logged yet'}${p.how ? ' · ' + esc(p.how) : ''}</div>
      ${p.summary ? `<div style="font-size:14px;margin-top:6px;white-space:pre-wrap">${esc(p.summary)}</div>` : ''}
      ${p.tasks.length ? `<div class="muted" style="font-size:12px;margin-top:8px">Open tasks</div>${p.tasks.map(t => `<div style="font-size:14px">• ${esc(t.title)}${t.due ? ` <span class="muted">(${shortDate(t.due.slice(0, 10))})</span>` : ''}${t.waiting ? ' <span class="badge">waiting</span>' : ''}</div>`).join('')}` : ''}
      <button class="addrow" style="margin-top:10px" data-addfor="${esc(p.id)}" data-name="${esc((p.name || '').split(' ')[0])}">+ Task for ${esc((p.name || 'them').split(' ')[0])}</button></div>`;
  }).join('');
  const names = r.unmatched.map(m => (e.attendees.find(a => (a.email || '').toLowerCase() === m) || {}).name || m);
  return `<span class="lbl2">From your CRM</span>${people || '<p class="muted" style="margin:0">Nobody in this meeting is in your CRM yet.</p>'}
    ${names.length && people ? `<p class="muted" style="font-size:12px;margin:8px 0 0">Not in your CRM: ${esc(names.join(', '))}</p>` : ''}`;
}
function loadBrief(e, key) {
  const emails = e.attendees.filter(a => !a.self && a.email).map(a => a.email);
  if (!emails.length || (!connected() && !S.demo)) return;
  $('crm').innerHTML = '<span class="lbl2">From your CRM</span><p class="muted" style="margin:0">Looking up the attendees…</p>';
  crmPending[key] = crmCache[key] ? Promise.resolve(crmCache[key]) : (S.demo ? Promise.resolve(demoBrief(emails)) : post('/api/brief', { emails }));
  crmPending[key].then(r => {
    crmCache[key] = r;
    const box = $('crm'); if (!box) return;
    box.innerHTML = crmHtml(r, e);
    box.querySelectorAll('[data-addfor]').forEach(b => b.onclick = () => openAddTask({ person: { id: b.dataset.addfor, name: b.dataset.name } }));
  }).catch(err => { delete crmCache[key]; const box = $('crm'); if (box) box.innerHTML = `<span class="lbl2">From your CRM</span><div class="errbox">${esc(err.message)}</div>`; });
}
function loadThreads(e, key) {
  const emails = e.attendees.filter(a => !a.self && a.email).map(a => a.email);
  if (!emails.length || (!connected() && !S.demo)) return;
  const p = mailCache[key] ? Promise.resolve(mailCache[key]) : (S.demo ? Promise.resolve(demoThreads()) : post('/api/mail/threads', { emails }));
  p.then(r => {
    mailCache[key] = r;
    const box = $('mails'); if (!box || !r.messages.length) return;
    const acct = encodeURIComponent(r.account || '0');
    box.innerHTML = `<span class="lbl2">Recent email with them</span><div class="card" style="padding:6px 14px">${r.messages.map(m => `<a class="thread" href="https://mail.google.com/mail/u/${acct}/#all/${m.threadId}" target="_blank" rel="noopener"><b style="font-weight:600">${esc(m.subject)}</b><div class="muted" style="font-size:12px">${m.mine ? 'You' : esc(m.from.name)} · ${mailTime(m.at)}</div></a>`).join('')}</div>`;
  }).catch(err => { const box = $('mails'); if (box) box.innerHTML = `<span class="lbl2">Recent email with them</span><div class="errbox">${esc(err.message)}</div>`; });
}
function demoBrief(emails) {
  return { unmatched: emails.slice(1), people: [{ id: 'demo-p1', url: '#', name: 'Dana Fox', email: emails[0], role: 'CFO', company: 'Acme Corp', tier: 'A - Key', summary: 'Met at the Vienna summit in June. Interested in a pilot for Q1; asked for pricing and two references. Last call went well.', how: 'Met at a conference', lastContacted: addDays(today(), -26), followStatus: 'Overdue', nextFollowUp: null, latestInteraction: null, latestMeeting: null,
    tasks: [{ id: 'demo-1', title: 'Send proposal to Acme', due: addDays(today(), -1), status: 'Not started', waiting: false }, { id: 'demo-w', title: 'Dana to confirm budget', due: null, status: 'Not started', waiting: true }] }] };
}
function demoThreads() {
  const now = Date.now();
  return { account: 'me@example.com', messages: [{ threadId: 'x1', subject: 'Re: pilot terms', from: { name: 'Dana Fox' }, mine: false, at: now - 2 * 864e5 }, { threadId: 'x2', subject: 'Pricing and references', from: { name: 'Me' }, mine: true, at: now - 9 * 864e5 }] };
}

function openTask(id) {
  const t = findTask(id); if (!t) return;
  if(isSharedTask(t))return openSharedTask(t);
  openSheet(`<h2>${esc(t.title)}</h2>
    <p class="muted" style="margin:2px 0 10px">${[t.status, dueDay(t) ? 'due ' + shortDate(dueDay(t)) + (hasTime(t) ? ' ' + hm(minutesIn(dueDay(t), t.due)) : '') : 'no due date', t.types.join(', ')].filter(Boolean).join(' · ')}</p>
    ${t.next ? `<span class="lbl2">Next step</span><div>${linkify(t.next)}</div>` : ''}
    <div class="row" style="margin-top:14px;flex-wrap:wrap"><button class="btn day" id="tDone">${t.status === 'Done' ? 'Mark not done' : 'Mark done'}</button>
      <button class="btn" id="tBlock">Block time</button><a class="btn" href="${esc(t.url)}" target="_blank" rel="noopener">Open in Notion</a><button class="btn" id="tClose">Close</button></div>`);
  $('tDone').onclick = () => { closeSheet(); toggleTask(id); };
  $('tBlock').onclick = () => { closeSheet(); openEventForm({ title: t.title, description: `Task: ${t.url}`, date: dueDay(t) && dueDay(t) >= today() ? dueDay(t) : (viewDate >= today() ? viewDate : today()) }); };
  $('tClose').onclick = closeSheet;
}
function findTask(id) {
  const tasks=combinedTasks();if (!tasks) return null;
  return tasks.open.find(t => t.id === id) || Object.values(tasks.doneOn).flat().find(t => t.id === id) || sharedExtras().flatMap(x => x.open).find(t => t.id === id) || null;
}
function openAddTask(o = {}) {
  const person=o.person, personalOnly=!!(person||o.notes);
  const dueDefault=()=>o.date||(viewDate>=today()?viewDate:today());
  let source=o.list?'list:'+o.list:'personal', dueTouched=!!o.date, due=source.startsWith('list:')&&!o.date?'':dueDefault(), type='';
  openSheet(`<h2>New task</h2><p class="muted" id="taskDestination">Goes into your personal Notion task database.</p><span class="lbl2">Save to</span><div class="chips" id="sourceChips"><button class="chip on" data-source="personal">Personal</button><button class="chip" data-source="shared" ${personalOnly||!sharedTaskEditable()?'disabled':''}>Shared</button>${sharedExtras().map(x=>`<button class="chip" data-source="list:${esc(x.list.id)}" ${personalOnly||!sharedTaskEditable()?'disabled':''}>${esc(x.list.title)}</button>`).join('')}</div>${personalOnly?'<p class="mu">Mail/CRM-linked tasks stay personal. Shared tasks never inherit private notes or links.</p>':!sharedTaskEditable()?'<p class="mu">Connect and refresh the shared list in Settings to add shared tasks.</p>':''}<input class="field" id="tTitle" placeholder="What needs doing?" maxlength="200" value="${esc(o.title||'')}" autofocus><span class="lbl2">Due</span><div class="chips" id="dueChips"></div><input class="field" id="dueDate" type="date" value="${due}"><div id="personalType"><span class="lbl2">Type</span><div class="chips" id="typeChips"></div></div><div class="row" style="margin-top:16px"><button class="btn day" id="tSave">Add task</button><button class="btn" id="tCancel">Cancel</button></div>`);
  const draw=()=>{
    $('dueChips').innerHTML=[[today(),'Today'],[addDays(today(),1),'Tomorrow'],['','No date']].map(([d,l])=>`<button class="chip ${due===d?'on':''}" data-d="${d}">${l}</button>`).join('');
    $('typeChips').innerHTML=[['','None'],['Personal','Personal'],['Work','Work']].map(([v,l])=>`<button class="chip ${type===v?'on':''}" data-t="${v}">${l}</button>`).join('');
    $('dueChips').querySelectorAll('button').forEach(b=>b.onclick=()=>{due=b.dataset.d;dueTouched=true;$('dueDate').value=due;draw();});
    $('typeChips').querySelectorAll('button').forEach(b=>b.onclick=()=>{type=b.dataset.t;draw();});
    $('sourceChips').querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset.source===source);b.onclick=()=>{source=b.dataset.source;if(!dueTouched){due=source.startsWith('list:')?'':dueDefault();$('dueDate').value=due;}syncSource();draw();};});
  };
  const syncSource=()=>{const ex=sharedExtras().find(x=>'list:'+x.list.id===source);$('personalType').hidden=source!=='personal';$('taskDestination').textContent=ex?'Shared '+ex.list.title+' list in anaymatti@gmail.com. Also visible in Google Tasks.':source==='shared'?'Shared with anyone using the selected list in anaymatti@gmail.com.':'Goes into your personal Notion task database.';};
  draw();syncSource();$('dueDate').onchange=()=>{due=$('dueDate').value;dueTouched=true;draw();};$('tCancel').onclick=closeSheet;
  const isSh=()=>source==='shared'||source.startsWith('list:');
  $('tSave').onclick=async()=>{
    const title=$('tTitle').value.trim();if(!title)return $('tTitle').focus();
    $('tSave').disabled=true;
    try{
      if(isSh()){
        if(!sharedTaskEditable()||personalOnly)throw Error('Refresh shared tasks before adding.');
        const lid=source.startsWith('list:')?source.slice(5):undefined;
        const r=await post('/api/shared-tasks/add',{title,due:due||undefined,listId:lid});
        S.sharedTasks=S.sharedTasks||{at:Date.now(),open:[],doneOn:{}};
        const ex=lid&&sharedExtras().find(x=>x.list.id===lid);
        if(ex)ex.open.push(r.task);else S.sharedTasks.open.push(r.task);S.sharedTasks.at=Date.now();
      }else{
        if(S.tasks===null)S.tasks={at:Date.now(),open:[],doneOn:{}};
        if(S.demo)S.tasks.open.push({id:'demo-'+Date.now(),title,status:'Not started',due:due||null,done:null,types:type?[type]:[],tags:[],waiting:false,crm:!!person,people:[],next:'',url:'#'});
        else{const r=await post('/api/tasks/add',{title,due:due||undefined,type:type||undefined,person:person?person.id:undefined,notes:o.notes||undefined});S.tasks.open.push(r.task);}
      }
      save();closeSheet();render();toast(isSh()?'Shared task added':'Task added');
    }catch(e){if(isSh()){S.status.sharedTasks={ok:false,at:Date.now(),message:'Could not confirm the shared task add. Refresh the list before retrying.'};save();closeSheet();render();toast('Could not confirm the add. Refresh shared tasks before retrying.');}else{if($('tSave'))$('tSave').disabled=false;toast('Could not add: '+e.message);}}
  };
}

function toggleTask(id) {
  const shared=findTask(id);if(isSharedTask(shared))return toggleSharedTask(shared);
  const T = S.tasks, t = findTask(id); if (!t || !T) return;
  const wasDone = t.status === 'Done', doneList = T.doneOn[today()] || (T.doneOn[today()] = []);
  const prevStatus = wasDone ? 'Not started' : t.status;
  const apply = nowDone => {
    if (nowDone) { T.open = T.open.filter(x => x.id !== id); if (!doneList.some(x => x.id === id)) doneList.push({ ...t, status: 'Done', done: today() }); }
    else { T.doneOn[today()] = doneList.filter(x => x.id !== id); if (!T.open.some(x => x.id === id)) T.open.push({ ...t, status: prevStatus, done: null }); }
    save(); render();
  };
  const send = async nowDone => { if (S.demo) return; await post(nowDone ? '/api/tasks/done' : '/api/tasks/reopen', nowDone ? { id, date: today() } : { id, status: prevStatus }); };
  const nowDone = !wasDone;
  apply(nowDone);
  send(nowDone).then(() => toast(nowDone ? `Done · ${t.title}` : `Reopened · ${t.title}`, 'Undo', () => { apply(!nowDone); send(!nowDone).catch(e => toast('Undo failed in Notion: ' + e.message)); }))
    .catch(e => { apply(!nowDone); toast('Notion did not accept that: ' + e.message); });
}

/* ---- add an event to Google Calendar ---- */
function openEventForm(o = {}) {
  const base = o.date || (viewDate >= today() ? viewDate : today());
  const nowM = new Date().getHours() * 60 + new Date().getMinutes();
  let startMin = o.startMin != null ? o.startMin : (base === today() ? Math.ceil((nowM + 5) / 30) * 30 : 9 * 60);
  startMin = Math.max(0, Math.min(startMin, 23 * 60 + 30));
  const t = m => hm(Math.min(m, 1439));
  const endMin0 = o.endMin != null ? o.endMin : startMin + 60;
  openSheet(`<h2>New event</h2><p class="muted" style="margin:2px 0 4px">Added to your Google Calendar.</p>
    <input class="field" id="evTitle" placeholder="Title" maxlength="200" value="${esc(o.title || '')}" autofocus>
    <label class="ck2"><input type="checkbox" id="evAll"> All day</label>
    <div class="row"><input class="field" type="date" id="evDate" value="${base}"><input class="field" type="date" id="evDate2" value="${base}" hidden></div>
    <div class="row" id="evTimes"><input class="field" type="time" id="evStart" value="${t(startMin)}"><input class="field" type="time" id="evEnd" value="${t(endMin0)}"></div>
    <input class="field" id="evWhere" placeholder="Where (optional)">
    <input class="field" id="evGuests" placeholder="Guests: email addresses separated by commas (optional)" inputmode="email">
    <div class="mu" id="evGuestNote" hidden style="margin:6px 2px 0">Guests get a calendar invitation when you save.</div>
    <label class="ck2"><input type="checkbox" id="evMeet"> Add a Google Meet link</label>
    ${evWritableCals().length > 1 ? `<label class="lbl2" for="evCal" style="margin-top:10px">Calendar</label><select class="field" style="margin-top:0" id="evCal">${evWritableCals().map(x => `<option value="${esc(x.id)}" ${x.primary ? 'selected' : ''}>${esc(x.summary || x.id)}${x.primary ? ' · main calendar' : ''}</option>`).join('')}</select>` : ''}
    <div class="row" style="margin-top:16px"><button class="btn day" id="evSave">Add to calendar</button><button class="btn" id="evCancel">Cancel</button></div>`);
  const mins = v => { const [h, m] = (v || '0:0').split(':').map(Number); return h * 60 + m; };
  let span = Math.max(15, endMin0 - startMin);
  $('evStart').onchange = () => { $('evEnd').value = t(mins($('evStart').value) + span); };
  $('evEnd').onchange = () => { span = Math.max(15, mins($('evEnd').value) - mins($('evStart').value)); };
  $('evAll').onchange = () => { const a = $('evAll').checked; $('evTimes').hidden = a; $('evDate2').hidden = !a; };
  $('evGuests').oninput = () => { $('evGuestNote').hidden = !$('evGuests').value.trim(); };
  $('evCancel').onclick = closeSheet;
  $('evSave').onclick = async () => {
    const title = $('evTitle').value.trim(); if (!title) return $('evTitle').focus();
    const all = $('evAll').checked, date = $('evDate').value; if (!date) return toast('Pick a date.');
    const guests = $('evGuests').value.split(/[\s,;]+/).filter(Boolean);
    if (guests.some(g => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(g))) return toast('Check the guest email addresses.');
    let body = { title, location: $('evWhere').value.trim() || undefined, description: o.description, guests, meet: $('evMeet').checked };
    if (all) { const end = $('evDate2').value || date; if (end < date) return toast('The end date is before the start.'); body = { ...body, allDay: true, start: date, end: addDays(end, 1) }; }
    else {
      const s = new Date(`${date}T${$('evStart').value}`), e = new Date(`${date}T${$('evEnd').value}`);
      if (isNaN(s) || isNaN(e) || e <= s) return toast('The end time must be after the start.');
      body = { ...body, start: s.toISOString(), end: e.toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    }
    if ($('evCal')) body.calendarId = $('evCal').value;
    $('evSave').disabled = true;
    try {
      if (S.demo) {
        const c = S.cache[date] || (S.cache[date] = { at: Date.now(), events: [], calendars: [], errors: [] });
        c.events.push({ id: 'demo-' + Date.now(), uid: 'demo-' + Date.now(), calendar: 'Demo', title, start: body.start, end: body.end, allDay: !!all, location: body.location || '', description: '', video: null, link: null, response: 'accepted', busy: true, organizer: '', attendees: [], attendeeCount: 0 });
        c.events.sort((a, b) => (b.allDay - a.allDay) || (Date.parse(a.start) - Date.parse(b.start)));
      } else await post('/api/calendar/add', body);
      closeSheet(); toast(guests.length ? `Event added · invitations sent to ${guests.length}` : 'Event added');
      viewDate = date; if (S.demo) { save(); render(); } else await loadDay(date);
    } catch (err) { $('evSave').disabled = false; toast('Could not add the event: ' + err.message); }
  };
}
function openFabMenu() {
  openSheet(`<h2>Add</h2>
    <button class="menu" id="fSay"><i>🎤</i><span>Say or type it<small>“Call the bank tomorrow at 4”</small></span></button>
    <button class="menu" id="fEv"><i>▦</i><span>New event<small>On your Google Calendar</small></span></button>
    <button class="menu" id="fTask"><i>☑</i><span>New task<small>In your Notion task database</small></span></button>
    <button class="menu" id="fNote"><i>✎</i><span>New meeting note<small>In your Notion Meetings database</small></span></button>
    <a class="menu" href="${MEETINGS_DB_URL}" target="_blank" rel="noopener"><i>▤</i><span>Open Meetings database<small>In Notion</small></span></a>`);
  $('fSay').onclick = () => { closeSheet(); openQuickAdd(); };
  $('fEv').onclick = () => { closeSheet(); openEventForm(); };
  $('fTask').onclick = () => { closeSheet(); openAddTask(); };
  $('fNote').onclick = () => { closeSheet(); startMeetingNote({ title: 'Meeting', start: new Date().toISOString() }); };
}
async function startMeetingNote(o) {
  if (S.demo) return toast('Demo: this would create a note in your Notion Meetings database.');
  if (!connected()) return toast('Connect in Settings first.');
  toast('Creating the meeting note…');
  try {
    const r = await post('/api/meetings/new', { title: o.title || 'Meeting', start: o.start, end: o.end, attendees: o.attendees || [] });
    toast('Meeting note created', 'Open in Notion', () => window.open(r.url, '_blank', 'noopener'));
  } catch (e) { toast('Could not create the note: ' + e.message); }
}
function openMailTask(id) {
  const m = S.inbox && S.inbox.messages.find(x => x.id === id); if (!m) return;
  openAddTask({ title: `Reply: ${m.subject.replace(/^((re|fwd?|aw|wg):\s*)+/i, '')}`.slice(0, 200), notes: `Mail from ${m.from.name} <${m.from.email}>\n${mailLink(m)}`, person: m.crm ? { id: m.crm.id, name: m.crm.name.split(' ')[0] } : undefined });
}

/* ---------- events ---------- */
function bind(root) {
  root.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => openEvent(b.dataset.ev));
  root.querySelectorAll('[data-done]').forEach(b => b.onclick = () => toggleTask(b.dataset.done));
  root.querySelectorAll('[data-task]').forEach(b => b.onclick = () => openTask(b.dataset.task));
  root.querySelectorAll('[data-hold]').forEach(b => b.onclick = () => openHolding(+b.dataset.hold));
  root.querySelectorAll('[data-cnt]').forEach(b => b.onclick = () => { bump(b.dataset.date, b.dataset.key, +b.dataset.by); render(); });
  root.querySelectorAll('[data-flag]').forEach(b => b.onchange = () => { setFlag(b.dataset.date, b.dataset.flag, b.checked); render(); });
  root.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { viewDate = b.dataset.day; gDraft = ''; gEdit = null; render(); loadDay(viewDate); });
  root.querySelectorAll('[data-mf]').forEach(b => b.onclick = () => { mailFilter = b.dataset.mf; render(); });
  root.querySelectorAll('[data-mopen]').forEach(b => b.onclick = () => toggleMail(b.dataset.mopen));
  root.querySelectorAll('[data-mtask]').forEach(b => b.onclick = () => openMailTask(b.dataset.mtask));
  root.querySelectorAll('[data-rev]').forEach(b => b.onclick = () => { reviewDate = b.dataset.rev; view = 'review'; render(); window.scrollTo(0, 0); loadDay(reviewDate); });
  root.querySelectorAll('[data-hist]').forEach(b => b.onclick = () => { histDays = +b.dataset.hist; render(); });
  root.querySelectorAll('[data-suppdel]').forEach(b => b.onclick = () => { if (!confirm(`Remove ${b.dataset.suppdel} from your list?`)) return; S.settings.supplements = suppList().filter(x => x !== b.dataset.suppdel); save(); render(); });
  root.querySelectorAll('[data-tagdel]').forEach(b => b.onclick = () => { S.tags = S.tags.filter(t => t !== b.dataset.tagdel); save(); render(); });
  root.querySelectorAll('[data-cal]').forEach(b => b.onclick = () => { const n = b.dataset.cal, h = S.settings.hiddenCals || (S.settings.hiddenCals = []), i = h.indexOf(n); if (i >= 0) h.splice(i, 1); else h.push(n); save(); render(); });
  root.querySelectorAll('[data-week-set]').forEach(b => b.onclick = () => { S.settings.weekDays = +b.dataset.weekSet; save(); render(); });
  root.querySelectorAll('[data-theme-set]').forEach(b => b.onclick = () => { S.settings.theme = b.dataset.themeSet; save(); applyTheme(); render(); });
  root.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(b.dataset.act));
  root.querySelectorAll('[data-wake]').forEach(b => b.onclick = () => openCompanion(b.dataset.wake));
  root.querySelectorAll('[data-rdchk]').forEach(b => b.onclick = () => { const v = b.dataset.rdchk, n = ($('rdchkNote') ? $('rdchkNote').value : '').trim().slice(0, 300); if (!RDCHK[v]) return; rdDraft = null; rdOpen = false; patchDay(today(), { readinessCheck: { v, note: n, score: readiness(today()).score, at: Date.now() } }); render(); });
  const rdNote = $('rdchkNote'); if (rdNote) rdNote.oninput = () => { rdDraft = rdNote.value; };
  root.querySelectorAll('[data-gact]').forEach(b => b.onclick = () => gAct(b.dataset.gact, b.dataset.date, b.dataset.id));
  const gNewEl = $('gNew'); if (gNewEl) gNewEl.oninput = () => { gDraft = gNewEl.value; };
  const gEditEl = $('gEditField'); if (gEditEl) gEditEl.oninput = () => { gEditDraft = gEditEl.value; };
  if (view === 'review' && !viewLocked(view)) bindReview(root);
  if (view === 'settings') { const f = $('importFile'); if (f) f.onchange = importData; bindLock(); const dl = $('dictLang'); if (dl) dl.onchange = () => { S.settings.dictLang = dl.value; save(); }; }
  const checkDetails = root.querySelector('#dayCheckDetails');
  if (checkDetails) checkDetails.ontoggle = () => { dayCheckOpen = checkDetails.open; };
  const sDet = root.querySelector('#suppDetails'); if (sDet) sDet.ontoggle = () => { suppOpen = sDet.open; };
  root.querySelectorAll('.setsec').forEach(d => d.ontoggle = () => { S.settings.secOpen = { ...(S.settings.secOpen || {}), [d.id]: d.open }; save(); });
  root.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { const id = b.dataset.jump; S.settings.secOpen = { ...(S.settings.secOpen || {}), [id]: true }; save(); const el = $(id); if (el) { el.open = true; el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } });
  root.querySelectorAll('[data-info]').forEach(b => b.onclick = () => { const t = $('info-' + b.dataset.info); if (!t) return; t.hidden = !t.hidden; b.setAttribute('aria-expanded', String(!t.hidden)); });
  const optionalDetails = root.querySelector('#reviewDetails');
  if (optionalDetails) optionalDetails.ontoggle = () => { reviewDetailsOpen = optionalDetails.open; };
  root.querySelectorAll('summary [data-cnt]').forEach(b => b.addEventListener('click', e => e.preventDefault()));
  const tray = root.querySelector('#tray');
  if (tray) tray.ontoggle = () => { S.settings.trayOpen = tray.open; save(); };
  root.querySelectorAll('.tray .mini').forEach(b => b.addEventListener('click', e => e.preventDefault()));
  const tl = root.querySelector('.tl');
  if (tl) tl.onclick = ev => { // tap an empty slot to add an event there
    if (ev.target.closest('.tev, .ttk')) return;
    const r = tl.getBoundingClientRect(), min = Math.round(((ev.clientY - r.top) / HH * 60 + +tl.dataset.start * 60) / 15) * 15;
    openEventForm({ date: viewDate, startMin: min });
  };
}
// On Android, "open the app" links go through an intent so the phone starts the app instead of a browser tab.
document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('a[data-android]');
  if (a && /Android/i.test(navigator.userAgent)) { ev.preventDefault(); location.href = a.dataset.android; }
});
async function act(a) {
  if (a === 'wprev') { viewDate = addDays(viewDate, -7); render(); loadDay(viewDate); }
  else if (a === 'mprev' || a === 'mnext') { const cur = mmSel && mmSel.forDate === viewDate ? mmSel.m : viewDate.slice(0, 7), dd = new Date(+cur.slice(0, 4), +cur.slice(5, 7) - 1 + (a === 'mnext' ? 1 : -1), 1); mmSel = { m: ymd(dd).slice(0, 7), forDate: viewDate }; render(); }
  else if (a === 'wnext') { viewDate = addDays(viewDate, 7); render(); loadDay(viewDate); }
  else if (a === 'supp-add') { const t = (prompt('Supplement name') || '').trim().slice(0, 40); if (t && !suppList().some(x => x.toLowerCase() === t.toLowerCase())) { S.settings.supplements = [...suppList(), t]; save(); render(); } }
  else if (a === 'lock-unlock') lockUnlock();
  else if (a === 'lock-now') lockNow();
  else if (a === 'lock-reset') { if (confirm('This removes the lock from this phone. Your data is not touched. Continue?')) { lsDel(LOCK_CRED); lockOpen = true; lockMsg = ''; render(); } }
  else if (a === 'tray-all') { trayAll = !trayAll; render(); }
  else if (a === 'track-toggle') { S.settings.trackOpen = !S.settings.trackOpen; save(); render(); }
  else if (a === 'today') { viewDate = today(); didScroll = false; render(); loadDay(viewDate); }
  else if (a === 'rprev') { reviewDate = addDays(reviewDate, -1); render(); loadDay(reviewDate); }
  else if (a === 'rnext') { reviewDate = addDays(reviewDate, 1); render(); loadDay(reviewDate); }
  else if (a === 'refresh') { loadDay(viewDate); loadInbox(); }
  else if (a === 'goto-settings' || a === 'to-settings') { view = 'settings'; sbMsg = null; render(); window.scrollTo(0, 0); sbRefresh(true); }
  else if (a === 'to-more') { view = 'more'; render(); window.scrollTo(0, 0); }
  else if (a === 'to-history') { view = 'history'; render(); window.scrollTo(0, 0); }
  else if (a === 'to-portfolio') { view = 'portfolio'; render(); window.scrollTo(0, 0); loadPrices(); }
  else if (a === 'crypto-refresh') loadPrices(true);
  else if (a === 'crypto-add') openAddHolding();
  else if (a === 'crypto-paste') openPasteHoldings();
  else if (a === 'crypto-hide') { S.settings.hideBalances = !S.settings.hideBalances; save(); render(); }
  else if (a === 'review-yesterday') { reviewDate = addDays(today(), -1); go('review'); }
  else if (a === 'add-task') openAddTask();
  else if (a === 'fab') openFabMenu();
  else if (a === 'rdchk-toggle') { rdOpen = !rdOpen; rdDraft = null; render(); }
  else if (a === 'readiness') openReadiness();
  else if (a === 'new-note-now') startMeetingNote({ title: 'Meeting', start: new Date().toISOString() });
  else if (a === 'new-tag') {
    const t = (prompt('New tag name') || '').trim().slice(0, 20);
    if (t && ![...BASE_TAGS, ...SPORT_TAGS, ...S.tags].some(x => x.toLowerCase() === t.toLowerCase())) { S.tags.push(t); save(); }
    if (t) { const cur = (S.reviews[reviewDate] || {}).tags || [], name = [...BASE_TAGS, ...SPORT_TAGS, ...S.tags].find(x => x.toLowerCase() === t.toLowerCase()); if (!cur.includes(name)) patchReview({ tags: [...cur, name] }); render(); }
  }
  else if (a === 'fill-notes') {
    const c = S.cache[reviewDate], done = (S.tasks && S.tasks.doneOn[reviewDate]) || [], lines = [];
    const timed = c ? c.events.filter(e => !e.allDay && !calHidden(e.calendar)) : [];
    if (timed.length) lines.push('Meetings: ' + timed.map(e => `${e.title} (${timeStr(e.start)})`).join(', '));
    if (done.length) lines.push('Done: ' + done.map(t => t.title).join(', '));
    const cur = (S.reviews[reviewDate] || {}).did || '', add = lines.filter(l => !cur.includes(l));
    if (add.length) { patchReview({ did: (cur ? cur.trimEnd() + '\n' : '') + add.join('\n') }); render(); }
  }
  else if (a === 'clear-review') { if (confirm('Clear this day\'s review?')) { delete S.reviews[reviewDate]; save(); render(); } }
  else if (a === 'wake-toggle') { wakeOpen = !wakeOpen; render(); }
  else if (a === 'wake-pick') openWakePicker();
  else if (a === 'alarm-unpair') { delete S.settings.alarmKey; save(); toast('Pairing forgotten. Wake-up taps ask in the alarm app again.'); render(); }
  else if (a === 'wake-open') openAlarmApp();
  else if (a === 'wake-check') checkAlarm();
  else if (a === 'wake-retry') { const t = (wakeNote && wakeNote.time) || (S.settings.alarmLast && S.settings.alarmLast.time); if (t) openCompanion(t); }
  else if (a === 'alarm-save') { saveAlarmSettings(); toast('Saved'); }
  else if (a === 'save-conn') { saveConn(); toast('Saved'); loadIntake(); }
  else if (a === 'intake-refresh') loadIntake();
  else if (a === 'connect') {
    saveConn(); const base = baseUrl();
    if (base === null) return toast('Enter the Worker address first.');
    window.open(base + '/auth/start?service=calendar', '_blank');
  }
  else if (a === 'check') {
    saveConn();
    const out = $('checkOut'); out.innerHTML = '<p class="muted">Checking…</p>';
    try {
      const r = await api('/api/status'), sc = r.calendarScopes || '';
      const full = /calendar\.events/.test(sc) && /gmail\.readonly/.test(sc);
      const lines = ['Worker reachable.',
        !r.calendarConnected ? 'Google Calendar and Gmail: <b>not connected yet</b>. Tap “Connect Google (Calendar and Gmail)”.'
          : full ? 'Google Calendar and Gmail: connected, including adding events.' : 'Google Calendar: connected, but <b>Gmail and adding events are not granted yet</b>. Tap “Connect Google (Calendar and Gmail)” again and approve.',
        r.connected ? 'Google Health (sleep, steps): connected.' : 'Google Health: <b>not connected</b>. Open Calorie tracker → Settings → Connect Google Health.',
        r.notion ? 'Notion: set up on the Worker.' : 'Notion: <b>not set up</b> on the Worker yet.',
        r.meetingsDb ? 'Meetings database: set up.' : 'Meetings database: <b>not set up</b> on the Worker yet.',
        r.crypto ? 'CoinMarketCap (Portfolio prices): set up.' : 'CoinMarketCap (Portfolio prices): <b>not set up</b> on the Worker yet. Optional.'];
      out.innerHTML = `<div class="${r.calendarConnected && full && r.connected && r.notion && r.meetingsDb ? 'okbox' : 'errbox'}">${lines.join('<br>')}</div>`;
    } catch (e) { out.innerHTML = `<div class="errbox">${esc(e.message)}</div>`; }
  }
  else if (a === 'sync-all') { saveConn(); loadIntake(); await syncHealth(30); loadInbox(); loadDay(view === 'review' ? reviewDate : viewDate); }
  else if (a === 'sb-save' || a === 'sb-refresh') {
    SharedBackup.setup($('sbUrl').value, $('sbTok').value); S.settings.backupHoldings = $('sbHold').checked; save();
    if (!SharedBackup.configured()) { sbMsg = { ok: false, text: 'Enter the Pocket CRM access token first.' }; return render(); }
    if (a === 'sb-refresh') { sbMsg = { ok: true, text: 'Checking…' }; render(); return sbRefresh(); }
    sbMsg = { ok: true, text: 'Backing up…' }; render();
    try { const b = await SharedBackup.save('myday', backupObject(!!S.settings.backupHoldings)); sbMsg = { ok: true, text: `Backed up (${b.size_kb} KB).` }; } catch (e) { sbMsg = { ok: false, text: e.message }; }
    render(); sbRefresh(true);
  }
  else if (a === 'sb-restore') {
    SharedBackup.setup($('sbUrl').value, $('sbTok').value);
    if (!confirm('Add the latest My Day backup from Notion to this phone? Days that are newer here stay as they are; nothing is deleted.')) return;
    sbMsg = { ok: true, text: 'Restoring…' }; render();
    try { const r = await SharedBackup.load('myday'); const n = mergeBackup(r.object); sbMsg = { ok: true, text: `Restored ${n} day${n === 1 ? '' : 's'} from the backup of ${new Date(r.at).toLocaleString()}.` }; } catch (e) { sbMsg = { ok: false, text: e.message }; }
    render();
  }
  else if (a === 'export') exportData();
  else if (a === 'import') $('importFile').click();
  else if (a === 'demo-on') { loadDemo(); render(); toast('Demo data loaded'); }
  else if (a === 'demo-off') { removeDemo(); render(); toast('Demo data removed'); }
  else if (a === 'force') forceRefresh();
}
function saveAlarmSettings() {
  S.settings.alarmTimes = [0, 1, 2].map(i => { const el = $('alarmT' + i), v = el ? el.value.trim() : ''; return /^\d{2}:\d{2}$/.test(v) ? v : ALARM_DEFAULT_TIMES[i]; });
  save();
}
function saveConn() {
  S.settings.appKey = ($('appKey') ? $('appKey').value : S.settings.appKey).trim();
  S.settings.baseUrl = ($('baseUrl') ? $('baseUrl').value : S.settings.baseUrl).trim();
  S.settings.intakeUrl = ($('intakeUrl') ? $('intakeUrl').value : S.settings.intakeUrl || '').trim();
  S.settings.intakeKey = ($('intakeKey') ? $('intakeKey').value : S.settings.intakeKey || '').trim();
  save();
}
let toastTimer;
function toast(msg, label, fn) {
  clearTimeout(toastTimer);
  $('toast').innerHTML = `<div class="toast"><span>${esc(msg)}</span>${label ? `<button id="toastBtn">${esc(label)}</button>` : ''}</div>`;
  if (label) $('toastBtn').onclick = () => { fn(); $('toast').innerHTML = ''; };
  toastTimer = setTimeout(() => { $('toast').innerHTML = ''; }, label ? 9000 : 3500);
}




/* ---------- quick add: one spoken or typed sentence becomes a task or an event ---------- */
// Everything is worked out on the phone with plain rules: no service, no cost. English first, with the basics of Spanish and German.
const QA_DAYS = { sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6, domingo: 0, lunes: 1, martes: 2, 'miércoles': 3, miercoles: 3, jueves: 4, viernes: 5, 'sábado': 6, sabado: 6, sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6 };
const QA_MONTHS = { january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12 };
const QA_EVENT_WORDS = /\b(lunch|dinner|breakfast|brunch|coffee|meeting|meet|call with|appointment|drinks|session|class|match|game|training|interview|flight|visit|party|concert|dentist|doctor|haircut|workshop|webinar|catch ?up|1:1)\b/i;
function parseQuick(text, now = new Date()) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim(), l = raw.toLowerCase();
  const cut = [], out = { kind: 'task', title: '', date: '', time: '', end: '', dur: 0, foundDate: false, foundTime: false, assumed: '' };
  const free = m => !cut.some(([a, b]) => m.index < b && m.index + m[0].length > a);
  const find = re => { const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'); let m; while ((m = g.exec(l))) { if (free(m)) return m; if (m[0].length === 0) g.lastIndex++; } return null; };
  const take = m => { cut.push([m.index, m.index + m[0].length]); return m; };
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), dow0 = d0.getDay();
  const plus = n => { const d = new Date(d0); d.setDate(d.getDate() + n); return ymd(d); };
  const pad = n => String(n).padStart(2, '0');
  const hint = /\b(morning|am\b)/.test(l) ? 'am' : /\b(afternoon|evening|tonight|night)\b/.test(l) ? 'pm' : '';
  const to24 = (h, mer, hnt = hint) => { if (mer === 'pm') return h === 12 ? 12 : h + 12; if (mer === 'am') return h === 12 ? 0 : h; if (h >= 13 || h === 0) return h % 24; if (hnt === 'pm') return h === 12 ? 12 : h + 12; if (hnt === 'am') return h === 12 ? 0 : h; return h >= 1 && h <= 7 ? h + 12 : h; };
  const setTime = (h, m) => { if (h > 23 || m > 59) return false; out.time = `${pad(h)}:${pad(m || 0)}`; out.foundTime = true; return true; };
  let m;
  // how long
  if ((m = find(/\bfor\s+(?:(half an?|an?|one)|(\d+(?:[.,]\d+)?))\s*(hours?|hrs?|h|minutes?|mins?)\b/))) {
    take(m); const hour = /^h/.test(m[3]), n = m[1] ? (/half/.test(m[1]) ? 0.5 : 1) : parseFloat(m[2].replace(',', '.'));
    out.dur = Math.max(5, Math.round(n * (hour ? 60 : 1)));
  }
  // a range: "1 to 2pm", "from 13:00 to 14:30"
  if ((m = find(/\b(from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|to|until|till)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/)) && (m[1] || m[3] || m[6] || m[4] || m[7])) {
    take(m); let m1 = m[4], m2 = m[7]; const h1r = +m[2], h2r = +m[5];
    let h2 = to24(h2r, m2), h1 = to24(h1r, m1 || m2 || '', m1 || m2 ? (m1 || m2) : hint);
    if (!m1 && m2 === 'pm' && h1 > h2) h1 = to24(h1r, 'am');
    if (setTime(h1, +(m[3] || 0))) { const e = h2 * 60 + +(m[6] || 0), s0 = h1 * 60 + +(m[3] || 0); out.dur = e > s0 ? e - s0 : 60; }
  }
  // "in 2 hours", "in 30 minutes"
  if (!out.foundTime && (m = find(/\bin\s+(?:(an?|half an?)|(\d+(?:[.,]\d+)?))\s*(hours?|hrs?|minutes?|mins?)\b/))) {
    take(m); const hour = /^h/.test(m[3]), n = m[1] ? (/half/.test(m[1]) ? 0.5 : 1) : parseFloat(m[2].replace(',', '.'));
    const t = new Date(now.getTime() + n * (hour ? 60 : 1) * 60000), r5 = Math.ceil((t.getHours() * 60 + t.getMinutes()) / 5) * 5;
    out.date = ymd(new Date(t.getFullYear(), t.getMonth(), t.getDate())); out.foundDate = true; setTime(Math.floor(r5 / 60) % 24, r5 % 60);
  }
  // a clock time
  if (!out.foundTime && (m = find(/\b(half past|quarter past|quarter to)\s+(\d{1,2})\b/))) {
    take(m); let h = to24(+m[2], '', hint); if (/to/.test(m[1])) { h = (h + 23) % 24; setTime(h, 45); } else setTime(h, /half/.test(m[1]) ? 30 : 15);
  }
  if (!out.foundTime && (m = find(/\b(noon|midday|midnight)\b/))) { take(m); setTime(/midnight/.test(m[1]) ? 0 : 12, 0); }
  if (!out.foundTime && (m = find(/\b(?:at|@|around|by|um|a las?)\s+(\d{1,2})(?:[:.h](\d{2}))?\s*(am|pm|uhr|h)?(?![\d])/))) { take(m); setTime(to24(+m[1], /^(am|pm)$/.test(m[3] || '') ? m[3] : ''), +(m[2] || 0)); }
  if (!out.foundTime && (m = find(/\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/))) { take(m); setTime(to24(+m[1], m[3] || ''), +m[2]); }
  if (!out.foundTime && (m = find(/\b(\d{1,2})\s*(am|pm|uhr)\b/))) { take(m); setTime(to24(+m[1], /^(am|pm)$/.test(m[2]) ? m[2] : ''), 0); }
  if (!out.foundTime && (m = find(/\b(\d{1,2})\s*o'?clock\b/))) { take(m); setTime(to24(+m[1], ''), 0); }
  // a day
  if ((m = find(/\b(?:on\s+)?(day after tomorrow|pasado ma[ñn]ana|[üu]bermorgen|tomorrow|tmrw|tmr|ma[ñn]ana|morgen|tonight|today|hoy|heute)\b/))) {
    take(m); const w = m[1]; out.date = /after|pasado|bermorgen/.test(w) ? plus(2) : /^(tomorrow|tmrw|tmr|ma|morgen)/.test(w) ? plus(1) : plus(0); out.foundDate = true;
  }
  if (!out.foundDate && (m = find(/\bin\s+(\d+)\s+(days?|weeks?)\b/))) { take(m); out.date = plus(+m[1] * (/^w/.test(m[2]) ? 7 : 1)); out.foundDate = true; }
  if (!out.foundDate && (m = find(/\bnext week\b/))) { take(m); out.date = plus(7 - ((dow0 + 6) % 7)); out.foundDate = true; }
  if (!out.foundDate && (m = find(/\b(?:this\s+)?weekend\b/))) { take(m); out.date = plus((6 - dow0 + 7) % 7 || 0); out.foundDate = true; }
  if (!out.foundDate && (m = find(/\b(?:(next|this|coming|on|el|am)\s+)?(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|domingo|lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag)\b/))) {
    take(m); const dw = QA_DAYS[m[2]], diff = (dw - dow0 + 7) % 7;
    out.date = m[1] === 'next' ? plus(7 - ((dow0 + 6) % 7) + ((dw + 6) % 7)) : plus(m[1] === 'this' ? diff : (diff === 0 ? 7 : diff)); out.foundDate = true;
  }
  if (!out.foundDate && (m = find(/\b(\d{4})-(\d{2})-(\d{2})\b/))) { take(m); out.date = m[0]; out.foundDate = true; }
  const monthRe = Object.keys(QA_MONTHS).sort((a, b) => b.length - a.length).join('|');
  const fromDM = (d, mo, y) => { let yr = y ? (y < 100 ? 2000 + y : y) : d0.getFullYear(); let dt = new Date(yr, mo - 1, d); if (dt.getMonth() !== mo - 1) return ''; if (!y && dt < d0) dt = new Date(yr + 1, mo - 1, d); return ymd(dt); };
  if (!out.foundDate && (m = find(new RegExp('\\b(?:on\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(' + monthRe + ')\\b')))) { const v = fromDM(+m[1], QA_MONTHS[m[2]]); if (v) { take(m); out.date = v; out.foundDate = true; } }
  if (!out.foundDate && (m = find(new RegExp('\\b(?:on\\s+)?(' + monthRe + ')\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b')))) { const v = fromDM(+m[2], QA_MONTHS[m[1]]); if (v) { take(m); out.date = v; out.foundDate = true; } }
  if (!out.foundDate && (m = find(/\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\b/))) { const v = fromDM(+m[1], +m[2], m[3] ? +m[3] : 0); if (v) { take(m); out.date = v; out.foundDate = true; } }
  if (!out.foundDate && (m = find(/\bthe\s+(\d{1,2})(?:st|nd|rd|th)\b/))) {
    take(m); let dt = new Date(d0.getFullYear(), d0.getMonth(), +m[1]); if (dt < d0) dt = new Date(d0.getFullYear(), d0.getMonth() + 1, +m[1]); out.date = ymd(dt); out.foundDate = true;
  }
  // a part of the day, when no clock time was said
  if (!out.foundTime && (m = find(/\b(?:in the |this )?(morning|afternoon|evening)\b|\btonight\b/))) {
    take(m); const w = m[1] || 'tonight'; setTime(w === 'morning' ? 9 : w === 'afternoon' ? 15 : w === 'evening' ? 19 : 20, 0); out.foundTime = true;
  }
  // defaults, so the preview is always a complete answer
  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (!out.foundDate) {
    out.date = plus(0);
    if (out.foundTime) { const [h, mi] = out.time.split(':').map(Number); if (h * 60 + mi <= nowMin) { out.date = plus(1); out.assumed = 'That time has passed today, so tomorrow.'; } }
    else out.assumed = 'No day said, so today.';
  }
  // title: what is left once the dates and times are taken out
  let title = raw;
  if (l.length === raw.length && cut.length) { const merged = cut.slice().sort((a, b) => a[0] - b[0]).reduce((acc, c) => { const last = acc[acc.length - 1]; if (last && c[0] <= last[1] + 1) last[1] = Math.max(last[1], c[1]); else acc.push([...c]); return acc; }, []); title = ''; let at = 0; for (const [a, b] of merged) { title += raw.slice(at, a) + ' '; at = b; } title += raw.slice(at); }
  title = title.replace(/\s+/g, ' ').trim();
  let kindWord = '';
  title = title.replace(/^(?:please\s+)?(?:remind me to|remind me|i need to|i have to|i should|don'?t forget to|add (?:a |an )?(task|event|meeting)(?: to| for| called)?|new (task|event|meeting)|create (?:a |an )?(task|event|meeting)|schedule (?:a |an )?(event|meeting)?|(task|event|todo|to-do)\s*[:,-]?|put (?:a |an )?(task|event))\s*/i, (_, ...g) => { kindWord = (g.slice(0, 7).find(x => /^(task|event|meeting|todo|to-do)$/i.test(x || '')) || (/^schedule/i.test(_) ? 'event' : '')).toLowerCase(); return ''; });
  for (let i = 0; i < 3; i++) title = title.replace(/(?:^|\s)(?:at|on|in|by|for|from|to|until|till|around|um|am|el|a las?|this|next|coming)$/i, '').replace(/^(?:at|on|in|by|for|from|to|until|till|around)\s+/i, '').trim();
  title = title.replace(/[\s,.;:-]+$/, '').trim();
  out.title = title ? title[0].toUpperCase() + title.slice(1) : '';
  // task or event?
  out.kind = /^(event|meeting)$/.test(kindWord) ? 'event' : /^(task|todo|to-do)$/.test(kindWord) ? 'task' : (out.dur || (out.foundTime && QA_EVENT_WORDS.test(raw))) ? 'event' : 'task';
  if (out.kind === 'event') { if (!out.foundTime) { out.time = '09:00'; } const [h, mi] = out.time.split(':').map(Number), e = h * 60 + mi + (out.dur || 60); out.end = `${pad(Math.min(23, Math.floor(e / 60)))}:${pad(e >= 1440 ? 59 : e % 60)}`; if (!out.foundTime) out.assumed = (out.assumed ? out.assumed + ' ' : '') + 'No time said, so 09:00.'; }
  return out;
}
const qa = { kind: 'task', forced: false };
const qaWhen = r => `${shortDate(r.date)}${r.kind === 'event' ? ` · ${r.time}–${r.end}` : r.foundTime ? ` · ${r.time}` : ''}`;
function quickRefresh() {
  const el = $('qaText'), box = $('qaPrev'); if (!el || !box) return;
  const r = parseQuick(el.value); if (!qa.forced) qa.kind = r.kind; else { r.kind = qa.kind; if (r.kind === 'event' && !r.end) { const [h, mi] = (r.time || '09:00').split(':').map(Number), e = h * 60 + mi + (r.dur || 60); r.time = r.time || '09:00'; r.end = hm(Math.min(e, 1439)); } }
  qa.r = r;
  if (!r.title) { box.innerHTML = '<p class="muted" style="margin:12px 2px 0">Say or type what you want to add.</p>'; $('qaAdd').disabled = true; $('qaMore').disabled = true; return; }
  box.innerHTML = `<div class="card qaprev"><div class="seg">${[['task', 'Task'], ['event', 'Event']].map(([k, t]) => `<button type="button" data-qk="${k}" class="${r.kind === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="qat">${esc(r.title)}</div><div class="muted qaw">📅 ${esc(qaWhen(r))}</div>${r.assumed ? `<div class="muted" style="font-size:12px;margin-top:4px">${esc(r.assumed)}</div>` : ''}</div>`;
  box.querySelectorAll('[data-qk]').forEach(b => b.onclick = () => { qa.kind = b.dataset.qk; qa.forced = true; quickRefresh(); });
  $('qaAdd').textContent = r.kind === 'event' ? 'Add event' : 'Add task'; $('qaAdd').disabled = false; $('qaMore').disabled = false;
}
async function createTaskNow({ title, date, time }) {
  if (S.tasks === null) S.tasks = { at: Date.now(), open: [], doneOn: {} };
  if (S.demo) { S.tasks.open.push({ id: 'demo-' + Date.now(), title, status: 'Not started', due: time ? `${date}T${time}:00` : date, done: null, types: [], tags: [], waiting: false, crm: false, people: [], next: '', url: '#' }); save(); return { timed: !!time }; }
  let r, timed = !!time;
  try { r = await post('/api/tasks/add', { title, due: time ? `${date}T${time}:00` : date }); }
  catch (e) { if (!time) throw e; timed = false; r = await post('/api/tasks/add', { title, due: date, notes: `Time: ${time}` }); } // the service only takes a day: keep the time in the notes
  S.tasks.open.push(r.task); save(); return { timed };
}
async function createEventNow({ title, date, time, end }) {
  const s0 = new Date(`${date}T${time}`), e0 = new Date(`${date}T${end}`);
  if (isNaN(s0) || isNaN(e0) || e0 <= s0) throw new Error('The end time must be after the start.');
  const body = { title, guests: [], meet: false, start: s0.toISOString(), end: e0.toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  if (S.demo) {
    const c = S.cache[date] || (S.cache[date] = { at: Date.now(), events: [], calendars: [], errors: [] });
    c.events.push({ id: 'demo-' + Date.now(), uid: 'demo-' + Date.now(), calendar: 'Demo', title, start: body.start, end: body.end, allDay: false, location: '', description: '', video: null, link: null, response: 'accepted', busy: true, organizer: '', attendees: [], attendeeCount: 0 });
    c.events.sort((a, b) => (b.allDay - a.allDay) || (Date.parse(a.start) - Date.parse(b.start))); save();
  } else await post('/api/calendar/add', body);
}
function openQuickAdd(text = '') {
  qa.kind = 'task'; qa.forced = false;
  openSheet(`<h2>Say or type it</h2><p class="muted" style="margin:2px 0 8px">Tap 🎤 and say it, for example “call the bank tomorrow at 4” or “lunch with Tom Friday 1pm”.</p>
    <div class="fw"><textarea class="field" id="qaText" rows="2" style="margin-top:0" placeholder="What do you want to add?">${esc(text)}</textarea><button class="mic mic-in" type="button" id="qaMic" data-mic="qa" aria-label="Dictate" aria-pressed="false">🎤</button></div>
    <div class="micstat" id="micStat-qa"></div><div id="qaPrev"></div>
    <div class="row" style="margin-top:14px;flex-wrap:wrap"><button class="btn day" id="qaAdd" disabled>Add task</button><button class="btn" id="qaMore" disabled>More options</button><button class="btn" id="qaCancel">Cancel</button></div>`);
  $('qaText').oninput = quickRefresh; $('qaMic').onclick = () => micStart('qa'); $('qaCancel').onclick = closeSheet;
  $('qaMore').onclick = () => { const r = qa.r; closeSheet(); if (!r) return; if (r.kind === 'event') { const [h, mi] = r.time.split(':').map(Number), [h2, mi2] = r.end.split(':').map(Number); openEventForm({ title: r.title, date: r.date, startMin: h * 60 + mi, endMin: h2 * 60 + mi2 }); } else openAddTask({ title: r.title, date: r.date, notes: r.foundTime ? `Time: ${r.time}` : undefined }); };
  $('qaAdd').onclick = async () => {
    const r = qa.r; if (!r || !r.title) return; $('qaAdd').disabled = true;
    try {
      if (micOn()) micStop();
      if (r.kind === 'event') { await createEventNow(r); closeSheet(); toast(`Event added · ${qaWhen(r)}`); viewDate = r.date; if (S.demo) render(); else await loadDay(r.date); }
      else { const t = await createTaskNow({ title: r.title, date: r.date, time: r.foundTime ? r.time : '' }); closeSheet(); toast(`Task added · ${shortDate(r.date)}${r.foundTime ? (t.timed ? ' ' + r.time : ' (time in the notes)') : ''}`); render(); }
    } catch (e) { $('qaAdd').disabled = false; toast('Could not add: ' + e.message); }
  };
  quickRefresh(); $('qaText').focus();
}
const micOn = () => mic.on;

/* ---------- dictation: speak instead of typing (Review: What happened, Best moment) ---------- */
// Chrome's own speech recognition. It sends the audio to Google to make the text; My Day keeps only the text.
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const DICT_LANGS = [['', 'Phone language'], ['en-GB', 'English'], ['es-ES', 'Español'], ['de-DE', 'Deutsch']];
const mic = { on: false, rec: null, key: '', stop: false, started: 0 };
const micField = k => $(k === 'did' ? 'did' : k === 'qa' ? 'qaText' : 'win');
function micUi(msg) {
  document.querySelectorAll('[data-mic]').forEach(b => { const on = mic.on && mic.key === b.dataset.mic; b.classList.toggle('rec', on); b.textContent = on ? '■' : '🎤'; b.setAttribute('aria-label', on ? 'Stop dictation' : 'Dictate'); b.setAttribute('aria-pressed', String(on)); });
  document.querySelectorAll('.micstat').forEach(e => { e.textContent = e.id === 'micStat-' + mic.key ? (msg || '') : ''; });
}
/** Adds spoken text at the end of the field: a space between, a capital letter at the start of a sentence. */
function micInsert(key, text) {
  const el = micField(key), t0 = text.trim(); if (!el || !t0) return;
  const cur = el.value, sep = !cur || /\s$/.test(cur) ? '' : ' ', cap = !cur.trim() || /[.!?]\s*$/.test(cur.trim());
  el.value = cur + sep + (cap ? t0[0].toUpperCase() + t0.slice(1) : t0);
  if (key === 'qa') quickRefresh(); else patchReview({ [key]: el.value });
}
function micStop() { mic.stop = true; mic.on = false; try { mic.rec && mic.rec.stop(); } catch { /* already stopped */ } micUi(''); }
function micStart(key) {
  if (!SpeechRec) return toast('Dictation is not available in this browser. Use the microphone on your keyboard instead.');
  if (mic.on) { const same = mic.key === key; micStop(); if (same) return; }
  const rec = new SpeechRec();
  rec.lang = S.settings.dictLang || navigator.language || 'en-GB'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  Object.assign(mic, { rec, key, on: true, stop: false, started: Date.now() });
  rec.onresult = ev => {
    let fin = '', interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) { const r = ev.results[i]; if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript; }
    if (fin) micInsert(key, fin);
    micUi(interim ? '… ' + interim : 'Listening…');
  };
  rec.onerror = ev => {
    if (ev.error === 'no-speech' || ev.error === 'aborted') return; // silence: onend restarts it
    mic.stop = true; mic.on = false;
    micUi({ 'not-allowed': 'The microphone is blocked. In Chrome: site settings, Microphone, Allow.', 'service-not-allowed': 'The microphone is blocked. In Chrome: site settings, Microphone, Allow.', network: 'Dictation needs a connection.', 'audio-capture': 'No microphone found.' }[ev.error] || 'Dictation stopped (' + ev.error + ').');
  };
  // Chrome ends a session after a pause; keep listening until Stop (at most two minutes).
  rec.onend = () => { if (mic.on && !mic.stop && mic.rec === rec && Date.now() - mic.started < 120000) { try { rec.start(); return; } catch { /* fall through */ } } if (mic.rec === rec && !mic.stop) { mic.on = false; micUi(''); } };
  try { rec.start(); micUi('Listening…'); } catch { mic.on = false; micUi('Could not start the microphone.'); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && mic.on) micStop(); });


/** A small ⓘ that shows or hides an explanation, so long notes do not take space until you want them. */
const infoHtml = (id, text) => `<button type="button" class="infoi" data-info="${id}" aria-expanded="false" aria-label="More information">ⓘ</button><p class="infotxt muted" id="info-${id}" hidden>${text}</p>`;
const secIsOpen = id => !!(S.settings.secOpen || {})[id];
const SECTIONS = [['connection', 'Connection'], ['display', 'Display'], ['calendars', 'Calendars'], ['shared', 'Shared tasks'], ['alarm', 'Alarm'], ['tags', 'Tags'], ['supps', 'Supplements'], ['dictation', 'Dictation'], ['lock', 'App lock'], ['backup', 'Backup'], ['data', 'Your data'], ['about', 'About']];
function secSummary(id) {
  const ago = () => { const l = SharedBackup.lastOk(); return l ? SharedBackup.ago(new Date(l).toISOString()) : 'not yet'; };
  return { connection: connected() ? 'Connected' : 'Not connected', display: S.settings.theme === 'light' ? 'Light' : S.settings.theme === 'auto' ? 'Match phone' : 'Dark', alarm: 'MyDay Alarm app', calendars: (() => { const n = calNames(); return n.length ? `${n.length - (S.settings.hiddenCals || []).filter(x => n.includes(x)).length} of ${n.length} shown` : ''; })(), tags: String(S.tags.length + SPORT_TAGS.length + BASE_TAGS.length), supps: String(suppList().length), dictation: (DICT_LANGS.find(x => x[0] === (S.settings.dictLang || '')) || DICT_LANGS[0])[1], lock: lockEnabled() ? 'On' : 'Off', backup: SharedBackup.configured() ? ago() : 'Not set up', data: '', about: BUILD }[id] || '';
}
const secOpenTag = (id, title) => `<details class="card setsec" id="sec-${id}" ${secIsOpen('sec-' + id) ? 'open' : ''}><summary><b>${title}</b><span class="muted">${esc(secSummary(id))}</span><i class="layout-chevron">⌄</i></summary><div class="secbody">`;

/* ---------- fingerprint lock (Review, History, Portfolio and the private counters) ---------- */
// The phone's own fingerprint or screen lock through WebAuthn. It keeps people who pick up your unlocked phone out of these screens;
// it does not encrypt what the browser has stored. Kept outside the app data, so it is never part of a backup.
const LOCK_CRED = 'myday.lock.cred', LOCK_MINS = 'myday.lock.mins', LOCKED_VIEWS = ['review', 'history', 'portfolio'];
const lsGet = (k, d = '') => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage off */ } };
const lsDel = k => { try { localStorage.removeItem(k); } catch { /* storage off */ } };
let lockOpen = false, lockHiddenAt = 0, lockSupported = null, lockMsg = '', lockTried = '';
const lockEnabled = () => !!lsGet(LOCK_CRED);
const lockMinutes = () => { const n = Number(lsGet(LOCK_MINS, '5')); return Number.isFinite(n) && n >= 0 ? n : 5; };
const lockedNow = () => lockEnabled() && !lockOpen;
const viewLocked = v => lockedNow() && LOCKED_VIEWS.includes(v);
const lockB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const lockUnb64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const lockRand = n => crypto.getRandomValues(new Uint8Array(n));
async function lockCheckSupport() {
  try { lockSupported = !!(window.PublicKeyCredential && navigator.credentials && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { lockSupported = false; }
  if (view === 'settings') renderAfterRefresh();
}
async function lockRegister() {
  const cred = await navigator.credentials.create({ publicKey: { challenge: lockRand(32), rp: { name: 'My Day', id: location.hostname }, user: { id: lockRand(16), name: 'my-day', displayName: 'My Day' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } });
  lsSet(LOCK_CRED, lockB64(cred.rawId));
}
/** Asks for the fingerprint (or the phone's PIN). Resolves true when it was given. */
async function lockUnlock() {
  if (!lockEnabled()) return true;
  try {
    await navigator.credentials.get({ publicKey: { challenge: lockRand(32), rpId: location.hostname, userVerification: 'required', timeout: 60000, allowCredentials: [{ type: 'public-key', id: lockUnb64(lsGet(LOCK_CRED)), transports: ['internal'] }] } });
    lockOpen = true; lockMsg = ''; render();
    return true;
  } catch { lockMsg = 'Not unlocked yet. Tap Unlock to try again.'; if (viewLocked(view)) render(); return false; }
}
function lockNow() { if (!lockEnabled()) return; lockOpen = false; lockTried = ''; closeSheet(); render(); }
const LOCK_NAMES = { review: 'Review', history: 'History', portfolio: 'Portfolio' };
function lockScreenHtml(v) {
  return `<div class="card lockbox"><div class="big">🔒</div><h2 style="margin:8px 0 4px">${LOCK_NAMES[v] || 'This screen'} is locked</h2><p class="muted" id="lockMsg">${esc(lockMsg || 'Touch the fingerprint sensor to open.')}</p><button class="btn day" data-act="lock-unlock">Unlock</button></div>`;
}
function lockSettingsHtml() {
  const on = lockEnabled();
  return `${secOpenTag('lock', 'App lock')}
      <label class="tick"><input type="checkbox" id="lockOn" ${on ? 'checked' : ''} ${lockSupported === false && !on ? 'disabled' : ''}> Lock Review, History and Portfolio with my fingerprint</label>
      <p class="muted" style="font-size:12px;margin:2px 0 6px">${lockSupported === false && !on ? 'This phone has no fingerprint or screen lock that the app can use. Set one up in the phone\'s settings first.' : 'Also hides alcohol, travel and illness on the Day screen and the portfolio line. The Day, Sports and More screens stay open.'}</p>
      ${on ? `<label class="lbl2" for="lockMins">Lock again after leaving the app for</label><select class="field" style="margin-top:0" id="lockMins">${[[0, 'At once'], [5, '5 minutes'], [15, '15 minutes'], [60, '1 hour']].map(([n, l]) => `<option value="${n}" ${lockMinutes() === n ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn" data-act="lock-now">🔒 Lock now</button><button class="btn" data-act="lock-reset">Can't unlock? Remove the lock</button></div>` : ''}
      ${lockMsg && view === 'settings' ? `<p class="muted" style="font-size:13px;margin:6px 0 0">${esc(lockMsg)}</p>` : ''}</div></details>`;
}
function bindLock() {
  const on = $('lockOn'); if (!on) return;
  on.onchange = async () => {
    lockMsg = '';
    if (on.checked) { try { await lockRegister(); lockOpen = true; } catch (e) { lockMsg = e && e.name === 'NotAllowedError' ? 'Cancelled.' : 'The lock could not be set up on this phone.'; } }
    else if (!lockOpen && !(await lockUnlock())) lockMsg = 'Unlock first to switch the lock off.';
    else { lsDel(LOCK_CRED); lockOpen = true; }
    render();
  };
  const m = $('lockMins'); if (m) m.onchange = () => lsSet(LOCK_MINS, m.value);
}
document.addEventListener('visibilitychange', () => {
  if (!lockEnabled()) return;
  if (document.visibilityState === 'hidden') { lockHiddenAt = Date.now(); return; }
  if (lockOpen && lockHiddenAt && Date.now() - lockHiddenAt >= lockMinutes() * 60000) lockNow();
});

/* ---------- backup / demo / refresh ---------- */
/* Shared backup client. The same code runs in My Day, Racket Rankings and Pocket CRM. Each app compresses its own data and
   sends it to the Pocket CRM service, which keeps it in the Notion database "App backups". */
const SharedBackup = (() => {
  const DEFAULT_URL = 'https://contact-capture.matthias-homan.workers.dev';
  const K = { url: 'sb.url', tok: 'sb.token', auto: 'sb.autoAt', last: 'sb.lastOk' };
  const get = (k, d = '') => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage off */ } };
  const NAMES = { myday: 'My Day', rankings: 'Racket Rankings', crm: 'Pocket CRM' };
  const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const api = {
    NAMES,
    url: () => (get(K.url) || DEFAULT_URL).replace(/\/+$/, ''),
    token: () => get(K.tok),
    configured: () => !!get(K.tok),
    setup(url, token) { set(K.url, (url || '').trim()); set(K.tok, (token || '').trim()); },
    lastOk: () => Number(get(K.last, '0')) || 0,
    device() { const m = /Android[^;)]*;\s*([^;)]+?)(?:\sBuild|\))/.exec(navigator.userAgent); return m && m[1] && m[1] !== 'K' ? m[1] : /Android/.test(navigator.userAgent) ? 'Android phone' : 'Browser'; },
    /** object -> "gz:<base64>" (or "raw:" when the browser cannot compress). */
    async pack(obj) {
      const bytes = new TextEncoder().encode(JSON.stringify(obj));
      if (typeof CompressionStream === 'function') return 'gz:' + b64(await pipe(bytes, new CompressionStream('gzip')));
      return 'raw:' + b64(bytes);
    },
    async unpack(str) {
      const raw = unb64(str.slice(str.indexOf(':') + 1));
      const bytes = str.startsWith('gz:') ? await pipe(raw, new DecompressionStream('gzip')) : raw;
      return JSON.parse(new TextDecoder().decode(bytes));
    },
    async call(path, init = {}) {
      let res;
      try { res = await fetch(api.url() + path, { ...init, headers: { Authorization: 'Bearer ' + api.token(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) }, signal: AbortSignal.timeout(45000) }); }
      catch { throw new Error('Could not reach the Pocket CRM service. Check the signal and the address.'); }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 401 ? 'The access token is wrong. Use the same token as Pocket CRM.' : data.error || `The service said no (${res.status}).`);
      return data;
    },
    async save(app, obj) {
      const data = await api.pack(obj);
      const res = await api.call('/backup/save', { method: 'POST', body: JSON.stringify({ app, data, device: api.device() }) });
      set(K.last, String(Date.now()));
      return res.backup;
    },
    async load(app) { const r = await api.call('/backup/load?app=' + app); return { ...r, object: await api.unpack(r.data) }; },
    async list() { return (await api.call('/backup/list')).backups; },
    /** Once a day when the app is opened (and it has something to save). Silent: never throws. */
    async auto(app, makeObject) {
      if (!api.configured() || !navigator.onLine) return false;
      if (Date.now() - (Number(get(K.auto, '0')) || 0) < 20 * 3600 * 1000) return false;
      try { const o = makeObject(); if (!o) return false; set(K.auto, String(Date.now())); await api.save(app, o); return true; } catch { set(K.auto, '0'); return false; }
    },
    /** "3 hours ago" style label. */
    ago(iso) { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); if (!(m >= 0)) return ''; if (m < 2) return 'just now'; if (m < 90) return m + ' minutes ago'; if (m < 36 * 60) return Math.round(m / 60) + ' hours ago'; return Math.round(m / 1440) + ' days ago'; },
  };
  return api;
})();

// What a backup holds: reviews and counters, prep notes, tags. Portfolio amounts only when asked for. Never the connection or keys.
function backupObject(withHoldings = true) {
  return { app: 'myday', version: 1, exportedAt: Date.now(), reviews: S.reviews, prep: S.prep, tags: S.tags, supplements: suppList(), sports: {plans:S.sports.plans}, ...(withHoldings ? { holdings: S.crypto.holdings } : {}) };
}
/** Adds a backup to what is on the phone: a day is replaced only by a newer version of it, nothing is deleted. Returns the number of days taken over. */
function mergeBackup(d) {
  if (!d || d.app !== 'myday' || typeof d.reviews !== 'object') throw new Error('not a backup from this app');
  let n = 0;
  for (const [date, rv] of Object.entries(d.reviews)) { const mine = S.reviews[date]; if (!mine || (rv.updatedAt || 0) > (mine.updatedAt || 0)) { S.reviews[date] = rv; n++; } }
  for (const [k, v] of Object.entries(d.prep || {})) if (!S.prep[k]) S.prep[k] = v;
  for(const [id,p] of Object.entries(d.sports?.plans||{})){if(p&&typeof p==='object'&&p.id===id&&(!S.sports.plans[id]||(p.updatedAt||0)>(S.sports.plans[id].updatedAt||0)))S.sports.plans[id]=p;}
  for (const t of d.tags || []) if (!S.tags.includes(t)) S.tags.push(t);
  if (Array.isArray(d.supplements)) for (const t of d.supplements) if (typeof t === 'string' && !suppList().includes(t)) S.settings.supplements = [...suppList(), t.slice(0, 40)];
  for (const h of d.holdings || []) if (h && h.id && !S.crypto.holdings.some(x => x.id === h.id)) S.crypto.holdings.push(h);
  save();
  return n;
}
function exportData() {
  const blob = new Blob([JSON.stringify(backupObject(), null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `myday-backup-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importData(ev) {
  const file = ev.target.files[0]; if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const n = mergeBackup(JSON.parse(r.result));
      render(); toast(`Imported ${n} day${n === 1 ? '' : 's'}`);
    } catch (e) { toast('Could not import: ' + e.message); }
  };
  r.readAsText(file);
}
function loadDemo() {
  const t = today(), at = (h, m = 0, d = t) => { const x = parseYmd(d); x.setHours(h, m); return x.toISOString(); };
  const ev = (id, title, h1, m1, h2, m2, extra = {}) => ({ id, uid: id, calendar: 'Demo', title, start: at(h1, m1), end: at(h2, m2), allDay: false, location: '', description: '', video: null, link: null, response: 'accepted', busy: true, recurring: false, organizer: '', attendees: [], attendeeCount: 0, ...extra });
  S.cache[t] = { at: Date.now(), calendars: ['Demo'], errors: [], events: [
    { ...ev('d0', 'Maria’s birthday', 0, 0, 0, 0), allDay: true, start: t, end: addDays(t, 1) },
    ev('d1', 'Team standup', 9, 30, 9, 45, { video: 'https://meet.example/standup', organizer: 'Sam Lee', attendeeCount: 6, attendees: [{ name: 'Sam Lee', email: 'sam@example.com', response: 'accepted', self: false, organizer: true, optional: false }, { name: 'Priya Nair', email: 'priya@example.com', response: 'tentative', self: false, organizer: false, optional: false }], description: 'Quick sync. Agenda: blockers, launch date.\nNotes: https://docs.example/standup' }),
    ev('d2', 'Pitch review with Acme', 11, 0, 12, 0, { location: 'Meeting room 2', response: 'tentative', attendeeCount: 3, attendees: [{ name: 'Dana Fox', email: 'dana@acme.example', response: 'accepted', self: false, organizer: true, optional: false }], organizer: 'Dana Fox', description: 'Walk through the deck and agree next steps.' }),
    ev('d5', 'Design check-in', 11, 30, 12, 0, { attendeeCount: 2 }),
    ev('d3', 'Lunch with Tom', 13, 0, 14, 0, { location: 'Café Central', busy: false }),
    ev('d4', '1:1 with manager', 15, 30, 16, 0, { video: 'https://meet.example/11', attendeeCount: 2 })] };
  const task = (id, title, due, status = 'Not started', types = ['Work']) => ({ id: 'demo-' + id, title, status, due, done: null, types, tags: [], waiting: false, crm: false, people: [], next: '', url: '#' });
  S.tasks = { at: Date.now(), open: [task('1', 'Send proposal to Acme', addDays(t, -1)), task('2', 'Prepare pitch notes', t), task('3', 'Book dentist', t, 'Not started', ['Personal']), task('9', 'Call the bank', `${t}T16:30:00`, 'Not started', ['Personal']), { ...task('8', 'Dana to confirm budget', null), waiting: true, crm: true }, task('4', 'Review budget', null, 'In progress'), task('5', 'Renew passport', addDays(t, 2), 'Not started', ['Personal']), task('6', 'Plan Q1 offsite', null)],
    doneOn: { [t]: [{ ...task('7', 'Reply to Dana', t), status: 'Done', done: t }] } };
  const now = Date.now();
  S.inbox = { at: now, account: 'me@example.com', unread: 3, messages: [
    { id: 'm1', threadId: 'a1', from: { name: 'Dana Fox', email: 'dana@acme.example' }, subject: 'Re: pilot terms', snippet: 'Thanks for sending this over. Can we move the kickoff to the week of the 16th? Legal wants one more look.', at: now - 36e5, starred: true, crm: { id: 'demo-p1', name: 'Dana Fox', tier: 'A - Key' } },
    { id: 'm2', threadId: 'a2', from: { name: 'Bank', email: 'noreply@bank.example' }, subject: 'Your October statement is ready', snippet: 'Your statement is now available in online banking.', at: now - 5 * 36e5, starred: false, crm: null },
    { id: 'm3', threadId: 'a3', from: { name: 'Tom Reid', email: 'tom@example.com' }, subject: 'Lunch on Thursday?', snippet: 'Are you free around one? Café Central again?', at: now - 3 * 864e5, starred: false, crm: null }] };
  for (let i = 1; i <= 21; i++) {
    const d = addDays(t, -i), seed = (i * 37) % 11, mood = 1 + ((seed + i) % 5);
    S.health[d] = Object.assign(S.health[d] || {}, { steps: 4000 + seed * 900, sleepMinutes: 360 + seed * 14, sleepDeepMin: 60 + seed, sleepRemMin: 80 + seed * 2, restingHr: 55 + (seed % 5), caloriesOut: 2300 + seed * 60, activeKcal: 500 + seed * 35, hrv: 40 + (seed % 7) * 2 });
    if (i % 4 !== 0) S.reviews[d] = { mood: Math.min(5, Math.max(1, S.health[d].sleepMinutes >= 420 ? mood + 1 : mood)), energy: 1 + (seed % 5), tags: [['Work'], ['Work', 'Run'], ['Social', 'Family', 'Golf 9'], ['Rest'], ['Work', 'Learning', 'Padel']][i % 5], did: ['Busy day of meetings, then a run.', 'Dinner with friends.', 'Quiet day, caught up on admin.', 'Long planning session.'][i % 4], win: i % 3 ? '' : 'Finished the report', updatedAt: Date.now() - i, demo: true };
  }
  S.health[t] = Object.assign(S.health[t] || {}, { steps: 5240, caloriesOut: 1860, sleepMinutes: 432, sleepDeepMin: 74, sleepRemMin: 98, restingHr: 56, hrv: 46 });
  S.intake = { [t]: { kcal: 960, protein: 58, carbs: 96, fat: 34, hasEstimate: true, estimateKcal: 620, updatedAt: new Date().toISOString() } };
  S.reviews[t] = Object.assign(S.reviews[t] || {}, { readinessCheck: { v: 'correct', note: '', score: 7, at: Date.now() } });
  S.health[addDays(t, -1)] = Object.assign(S.health[addDays(t, -1)] || {}, { steps: 9120 });
  S.crypto = { holdings: [{ id: 1, symbol: 'BTC', name: 'Bitcoin', amount: 0.05 }, { id: 1027, symbol: 'ETH', name: 'Ethereum', amount: 1.2 }, { id: 74, symbol: 'DOGE', name: 'Dogecoin', amount: 1500 }], quotes: {}, at: 0 };
  S.demo = true; S.status = {}; save();
}
function removeDemo() {
  S.demo = false; S.cache = {}; S.tasks = null; S.inbox = null; S.health = {}; S.intake = {}; S.status = {}; S.crypto = { holdings: [], quotes: {}, at: 0 };
  for (const [d, r] of Object.entries(S.reviews)) if (r.demo) delete S.reviews[d];
  save();
}
async function forceRefresh() {
  try {
    if (navigator.serviceWorker) (await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister());
    if (window.caches) (await caches.keys()).forEach(k => caches.delete(k));
  } catch { /* ignore */ }
  location.href = location.pathname + '?v=' + Date.now();
}

/* ---------- swipe between days ---------- */
let swipe = null;
document.addEventListener('touchstart', e => {
  const t = e.touches[0];
  swipe = view === 'today' && e.touches.length === 1 && !$('overlay').innerHTML && t.clientX > 24 && t.clientX < innerWidth - 24 // leave the screen edges to Android's own back gesture
    ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
}, { passive: true });
document.addEventListener('touchend', e => {
  if (!swipe) return;
  const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y, quick = Date.now() - swipe.at < 800;
  swipe = null;
  if (quick && Math.abs(dx) > 70 && Math.abs(dx) > 1.6 * Math.abs(dy)) changeDay(dx < 0 ? 1 : -1);
}, { passive: true });
document.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });

/* ---------------- combined personal / shared tasks ---------------- */
const sharedTime = at => at ? new Date(at).toLocaleString([], { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : 'never';
const isSharedTask = t => t && t.source === 'shared-google';
const sharedTaskReady = () => !!(S.sharedConnection?.connected && S.sharedConnection?.list);
const sharedTaskEditable = () => sharedTaskReady() && !!S.status.sharedTasks?.ok;
const sharedCalendarName = () => {
  for (const d of [viewDate,...agendaDates()]) {const name=sharedMeta(S.cache[d])?.summary||sharedMeta(S.sharedCalendar?.[d])?.summary;if(name)return name;}
  return 'anaymatti@gmail.com';
};
const sharedTaskColor = () => calColor(sharedCalendarName());
function combinedTasks() {
  if (!S.tasks && !S.sharedTasks) return null;
  const personal=S.tasks || {open:[],doneOn:{}}, shared=S.sharedTasks || {open:[],doneOn:{}};
  const days=new Set([...Object.keys(personal.doneOn||{}),...Object.keys(shared.doneOn||{})]);
  return {open:[...(personal.open||[]),...(shared.open||[])].sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999') || a.title.localeCompare(b.title)),doneOn:Object.fromEntries([...days].map(d=>[d,[...(personal.doneOn?.[d]||[]),...(shared.doneOn?.[d]||[])]]))};
}
function taskSourceState() {
  const personal=S.status.tasks, shared=S.status.sharedTasks;
  const p=personal?.ok ? `Personal · updated ${sharedTime(personal.at)}` : S.tasks ? `Personal · saved ${sharedTime(S.tasks.at)}` : 'Personal · not loaded';
  const s=shared?.ok ? `Shared · updated ${sharedTime(shared.at)}` : S.sharedTasks ? `Shared · saved ${sharedTime(S.sharedTasks.at)}` : 'Shared · not loaded';
  let warning='';
  if (shared && !shared.ok) warning=`<div class="errbox">${esc(shared.message)}${S.sharedTasks ? '<br>Showing saved shared tasks. Shared changes are paused.' : '<br>Shared tasks are not loaded, not an empty list.'}<br><button class="btn" style="font-size:12px;min-height:36px;padding:6px 9px" data-act="shared-settings">Shared task settings</button> <button class="btn" style="font-size:12px;min-height:36px;padding:6px 9px" data-act="shared-refresh">Refresh</button></div>`;
  else if (!S.sharedConnection?.connected) warning='<div class="mu" style="margin-top:8px">Shared Google Tasks are not connected. <button class="btn" style="font-size:12px;min-height:36px;padding:6px 9px" data-act="shared-settings">Set up</button></div>';
  else if (!S.sharedConnection.list) warning='<div class="mu" style="margin-top:8px">Choose the shared task list in Settings. <button class="btn" style="font-size:12px;min-height:36px;padding:6px 9px" data-act="shared-settings">Choose list</button></div>';
  return `<div class="mu" style="font-size:11px;margin:7px 0;display:flex;gap:12px;flex-wrap:wrap"><span>${esc(p)}</span><span>${esc(s)}</span></div>${warning}`;
}
// Google Calendar list metadata is the only authority for the shared calendar ID.
const SHARED_CALENDAR_ID='anaymatti@gmail.com';
const sharedMeta=c=>c?.calendarList?.find(x=>x.id===SHARED_CALENDAR_ID);
const completeRegular=c=>!!sharedMeta(c)&&!c.errors?.length;
const agendaDates=()=>[...new Set([...Object.keys(S.cache),...Object.keys(S.sharedCalendar||{})])];
const agendaBusy=new Map();
const agendaStatus=d=>S.status.agenda?.[d];
const calendarRange=d=>{const from=parseYmd(d).toISOString(),to=parseYmd(addDays(d,1)).toISOString();return `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;};
const calendarModel=c=>Array.isArray(c?.events)&&Array.isArray(c.calendars)&&Array.isArray(c.calendarList)&&Array.isArray(c.errors);
function calendarError(e){
  const code=e.httpStatus||0,msg=e.message||'';
  if(code===401 && /^Wrong or missing app key\.$/.test(msg)) return {kind:'key',text:'The sync service rejected the app key.'};
  if([401,403,409,503].includes(code)&&/Google rejected the Calendar|Calendar permission is missing|Shared Google access needs reconnecting|not connected|permission was refused/i.test(msg)) return {kind:'google',text:'The sync service reported a Google Calendar access problem.'};
  if(code===403&&/API.*not switched on|API needs enabling/i.test(msg)) return {kind:'configuration',text:'The sync service reported a Google Calendar setup problem.'};
  if(!code&&['TypeError','TimeoutError','AbortError'].includes(e.name)) return {kind:'network',text:'Could not reach the sync service.'};
  if([429,502,503,504].includes(code)) return {kind:'service',text:'The calendar sync service did not finish the request.'};
  return {kind:'other',text:'The calendar could not refresh.'};
}
async function calendarRead(route,date){
  for(let attempt=0;;attempt++){
    try{
      const out=await api(route+calendarRange(date),{cache:'no-store',signal:AbortSignal.timeout(5500)});
      if(!calendarModel(out))throw Error('Invalid Calendar response');
      return out;
    }catch(e){
      if(attempt || navigator.onLine===false || !['network','service'].includes(calendarError(e).kind) || e.httpStatus===429)throw e;
      await new Promise(r=>setTimeout(r,350));
    }
  }
}
function markShared(c){
  const m=sharedMeta(c);
  if(!m)return c;
  // The existing Worker identifies rows by calendar label, so only mark a label when it is unique.
  const unique=c.calendarList.filter(x=>x.summary===m.summary).length===1;
  return {...c,events:c.events.map(e=>e.calendarId===m.id||(unique&&e.calendar===m.summary)?{...e,calendarId:m.id,source:'shared-google',readOnly:true}:e),calendarList:c.calendarList.map(x=>x.id===m.id?{...x,readOnly:true}:x)};
}
function mergeSharedCalendar(date) {
  const regular=S.cache[date], saved=S.sharedCalendar?.[date];
  if(!regular&&!saved)return null;
  const p=regular?markShared(regular):{events:[],calendars:[],calendarList:[],errors:[]};
  if (completeRegular(p)||!saved) return {...p,events:dedupeEvents(p.events)};
  const byKey=new Set(saved.events.map(evKey));
  // Use one shared snapshot. Never merge the fallback with identifiable regular shared rows.
  const sharedNames=new Set([sharedMeta(p)?.summary,sharedMeta(saved)?.summary,SHARED_CALENDAR_ID].filter(Boolean));
  const independent=p.events.filter(e=>e.calendarId!==SHARED_CALENDAR_ID&&!sharedNames.has(e.calendar)&&!byKey.has(evKey(e)));
  return {...p,at:p.at||saved.at,events:dedupeEvents([...independent,...saved.events].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))),calendars:[...new Set([...p.calendars,...saved.calendars])],calendarList:[...p.calendarList.filter(x=>x.id!==SHARED_CALENDAR_ID),...saved.calendarList],errors:p.errors};
}
function agendaStatusHtml(d,c){
  if(!connected())return '';
  const st=agendaStatus(d), busy=agendaBusy.has(d);
  const p=S.cache[d], sh=completeRegular(p)?null:S.sharedCalendar?.[d];
  const time=sh&&p&&sh.at!==p.at ? `Personal ${sharedTime(p.at)} · Shared ${sharedTime(sh.at)}` : sharedTime(c?.at);
  if(!st && !c && !busy)return '';
  if(st?.ok===false){
    const subtitle=st.partial ? (st.kept ? `Showing saved personal events · ${sharedTime(p?.at)}.${st.fallback ? ` Shared calendar updated ${sharedTime(sh?.at)}.` : ''}` : sh&&!st.fallback ? `Shared events may be out of date · saved ${sharedTime(sh.at)}.` : 'Some calendar data is missing.') : (c?`Showing saved events · ${time}.`:'No saved events for this day.');
    return `<div class="errbox" id="agendaSync" role="status" style="margin:2px 0 8px"><b>${esc(st.text)}</b><div>${esc(subtitle)}</div><div class="row" style="flex-wrap:wrap;gap:6px 10px;margin-top:7px"><button class="btn" style="min-height:44px;font-size:12px;padding:5px 10px" data-act="agenda-refresh" ${busy?'disabled':''}>${busy?'Refreshing…':'Refresh'}</button><a class="btn" style="min-height:44px;font-size:12px;padding:5px 10px;display:inline-flex;align-items:center" href="https://calendar.google.com/" target="_blank" rel="noopener">Open Google Calendar</a></div></div>`;
  }
  return `<div id="agendaSync" class="mu" role="status" style="font-size:12px;margin:0 2px 7px">${busy?'Checking calendar…':`Calendar updated · ${esc(time)}`}</div>`;
}
function refreshAgenda(date){
  if(!connected())return;
  if(agendaBusy.has(date))return agendaBusy.get(date);
  const trim=store=>{for(const d of Object.keys(store).sort().slice(0,-21))delete store[d];};
  const run=async()=>{
    let regular,mainError,fallbackError;
    const at=()=>Date.now(), commit=()=>{save();if(view==='today'&&viewDate===date||view==='review'&&reviewDate===date)renderAfterRefresh();};
    let partial=false, kept=false;
    try {
      regular=await calendarRead('/api/calendar',date);
      partial=!!regular.errors.length;
      if(!partial||!S.cache[date]){
        S.cache[date]={...markShared(regular),at:at()};trim(S.cache);
      }else kept=true;
    }catch(e){mainError=calendarError(e);}
    let fallback=false;
    if(regular&&completeRegular(regular)){
      if(S.sharedCalendar)delete S.sharedCalendar[date];
    }else if(regular && !mainError && !completeRegular(S.cache[date])){
      // Only try the legacy route when the normal request reached the Worker. A network outage or bad key would hit both.
      try{
        const r=await calendarRead('/api/shared-calendar',date);
        if(!completeRegular(r))throw Error('Unexpected shared Calendar response');
        S.sharedCalendar=S.sharedCalendar||{};
        S.sharedCalendar[date]={...markShared(r),at:at()};trim(S.sharedCalendar);fallback=true;
      }catch(e){fallbackError=calendarError(e);}
    }
    const failure=mainError||fallbackError||(partial?{kind:'partial',text:'Calendar refresh was incomplete.'}:null);
    const ok=!failure && !!regular && (completeRegular(regular)||fallback);
    S.status.agenda=S.status.agenda||{};
    S.status.agenda[date]=ok?{ok:true,at:at()}:{ok:false,at:at(),partial:!!regular,kept,fallback,text:failure?.text||'Shared calendar could not refresh.'};trim(S.status.agenda);
    if(date===viewDate)S.status.cal={ok,at:at(),message:ok?'':S.status.agenda[date].text};
    agendaBusy.delete(date);commit();
  };
  const work=run();agendaBusy.set(date,work);
  if(view==='today'&&viewDate===date)renderAfterRefresh();
  return work;
}
let sharedLoadSerial=0;
async function loadSharedSources(date) {
  if(!connected()||S.demo)return;
  const serial=++sharedLoadSerial;
  const call=path=>api(path,{signal:AbortSignal.timeout(8000)});
  try{
    const c=await call('/api/shared-tasks/status');
    if(serial!==sharedLoadSerial)return;
    const old=S.sharedConnection;
    S.sharedConnection={...c,available:true};
    if(old?.list?.id&&old.list.id!==c.list?.id)S.sharedTasks=null;
    if(!c.connected)throw Error('Connect the shared Google Tasks account in Settings.');
    if(!c.list)throw Error('Choose an existing shared task list in Settings.');
    const tasks=await call(`/api/shared-tasks?date=${date}`);
    if(serial!==sharedLoadSerial)return;
    const at=Date.now(),previous=S.sharedTasks||{doneOn:{}};
    S.sharedTasks={at,open:tasks.open,doneOn:{...previous.doneOn,[date]:tasks.doneOn},extras:(tasks.extras||[]).map(x=>({list:x.list,open:x.open||[],error:x.error||''}))};
    S.status.sharedTasks={ok:true,at,message:''};
  }catch(e){
    if(serial!==sharedLoadSerial)return;
    const kind=calendarError(e).kind;
    if(['network','key','service'].includes(kind))S.sharedConnection={...S.sharedConnection,available:false};
    S.status.sharedTasks={ok:false,at:Date.now(),message:['network','service'].includes(kind)?'Shared tasks could not sync.':e.message};
  }
  save();
}
function sharedSettingsHtml() {
  const c=S.sharedConnection||{};
  return `<details class="card" id="sec-shared"><summary style="font-weight:600;cursor:pointer">Shared Google Tasks</summary><div style="margin-top:10px"><p class="muted">Personal tasks stay in Notion. Shared tasks use anaymatti@gmail.com, together in To-dos without switching accounts. Its calendar is read-only and uses the same colour.</p>
    <p class="mu">${c.connected ? 'Shared Google account connected.' : 'Shared Google account not connected.'}${c.list ? '<br>Selected list: '+esc(c.list.title) : '<br>No shared list selected.'}</p>
    <p class="mu">Google asks for task read/write access to all lists in this account, calendar read access, and account email verification. MyDay uses only the shared lists you select. No Gmail or Drive access.</p>
    <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="shared-check">Check shared connection</button><button class="btn day" data-act="shared-connect" ${c.available ? '' : 'disabled'}>${c.connected?'Reconnect shared Google':'Connect shared Google'}</button><button class="btn" data-act="shared-lists" ${c.connected?'':'disabled'}>Choose task lists</button></div>
    ${!c.available?'<p class="mu">Check the connection first. Setup is enabled only when the shared connection service is available.</p>':''}<p class="mu">${S.status.sharedTasks && !S.status.sharedTasks.ok ? esc(S.status.sharedTasks.message) : S.sharedTasks ? 'Tasks last updated '+esc(sharedTime(S.sharedTasks.at)) : ''}</p></div></details>`;
}
async function sharedConnectionCheck() {
  await loadSharedSources(viewDate);
  if (view !== 'settings') return;
  renderAfterRefresh();
  if (!refreshRenderPending) { const el=$('sec-shared');if(el){el.open=true;el.scrollIntoView({block:'start'});} }
}
function connectSharedGoogle() {
  if (!connected() || !S.sharedConnection?.available) return toast('Check the shared connection in Settings first.');
  const base=baseUrl();
  if (base!=='https://calorie-tracker.matthias-homan.workers.dev') return toast('Check the connection service address before connecting shared Google.');
  // A user gesture posts the existing key to the owning service, never a URL or chat.
  const form=document.createElement('form');form.method='POST';form.action=base+'/auth/start';form.target='_blank';form.style.display='none';
  for(const [name,value] of Object.entries({service:'shared-tasks',key:S.settings.appKey})){const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;form.append(input);}
  document.body.append(form);form.submit();form.remove();
}
async function chooseSharedList() {
  try {
    const out=await api('/api/shared-tasks/lists');
    const main=S.sharedConnection?.list?.id, extra=new Set((S.sharedConnection?.extraLists||[]).map(x=>x.id));
    openSheet(`<h2>Shared task lists</h2><p class="muted">Lists in anaymatti@gmail.com. Ticked lists show in MyDay, each as its own collapsed section. Your wife sees every list in Google Tasks.</p>${out.lists.map(x=>`<label class="tick"><input type="checkbox" data-lid="${esc(x.id)}" ${x.id===main?'checked disabled':extra.has(x.id)?'checked':''}> <span>${esc(x.title)}${x.id===main?' <span class="mu">· main list, always shown</span>':''}</span></label>`).join('')}<div class="row" style="flex-wrap:wrap;margin-top:12px"><button class="btn" id="sharedListNew">+ New list</button><button class="btn day" id="sharedListSave">Save</button><button class="btn" id="sharedListCancel">Cancel</button></div><button class="btn" style="margin-top:14px" id="sharedMainChange">Change main list</button>`);
    $('sharedListCancel').onclick=closeSheet;$('sharedMainChange').onclick=()=>chooseMainList();$('sharedListNew').onclick=newSharedList;
    $('sharedListSave').onclick=async()=>{const button=$('sharedListSave');button.disabled=true;try{const ids=[...document.querySelectorAll('#overlay input[data-lid]:checked:not(:disabled)')].map(i=>i.dataset.lid);const r=await post('/api/shared-tasks/extras',{listIds:ids});S.sharedConnection.extraLists=r.extraLists;save();closeSheet();await loadDay(viewDate);toast('Shared lists updated');}catch(e){button.disabled=false;toast(e.message);}};
  } catch(e){toast(e.message);}
}
function newSharedList() {
  openSheet(`<h2>New shared list</h2><p class="muted">Creates a list in anaymatti@gmail.com. It also appears in Google Tasks for your wife. MyDay can't rename or delete lists.</p><input class="field" id="nlName" placeholder="List name" maxlength="100"><div class="row" style="flex-wrap:wrap;margin-top:14px"><button class="btn day" id="nlCreate" disabled>Create list</button><button class="btn" id="nlCancel">Cancel</button></div>`);
  const input=$('nlName'),btn=$('nlCreate');
  input.oninput=()=>{const v=input.value.trim();btn.disabled=!v;btn.textContent=v?'Create list "'+v+'"':'Create list';};
  $('nlCancel').onclick=()=>chooseSharedList();
  btn.onclick=async()=>{const v=input.value.trim();if(!v)return;btn.disabled=true;try{const r=await post('/api/shared-tasks/create-list',{title:v});S.sharedConnection.extraLists=r.extraLists;save();closeSheet();await loadDay(viewDate);toast('List "'+r.list.title+'" created');}catch(e){btn.disabled=false;toast(e.message);}};
  input.focus();
}
async function chooseMainList() {
  try {
    const out=await api('/api/shared-tasks/lists');
    openSheet(`<h2>Shared task list</h2><p class="muted">Existing lists in anaymatti@gmail.com. Choosing one makes its tasks visible here. No new list is created.</p>${out.lists.length ? `<select class="field" id="sharedListChoice">${out.lists.map(x=>`<option value="${esc(x.id)}" ${S.sharedConnection?.list?.id===x.id?'selected':''}>${esc(x.title)}</option>`).join('')}</select><button class="btn day" style="margin-top:14px" id="sharedListSave">Use this shared list</button>`:'<p>No task lists were returned. Create a list in Google Tasks first, then refresh here.</p>'}<button class="btn" style="margin-top:14px" id="sharedListCancel">Cancel</button>`);
    $('sharedListCancel').onclick=closeSheet;
    if($('sharedListSave'))$('sharedListSave').onclick=async()=>{const button=$('sharedListSave');button.disabled=true;try{const chosen=await post('/api/shared-tasks/select',{listId:$('sharedListChoice').value});S.sharedConnection.list=chosen.list;S.sharedTasks=null;save();closeSheet();await loadDay(viewDate);toast('Shared list selected');}catch(e){button.disabled=false;toast(e.message);}};
  } catch(e){toast('Could not load shared lists: '+e.message);}
}
const sharedPendingTasks=new Set();
async function toggleSharedTask(task) {
  if(!sharedTaskEditable())return toast('Refresh shared tasks before changing them.');
  if(sharedPendingTasks.has(task.id))return;
  sharedPendingTasks.add(task.id);render();
  const action=task.status==='Done'?'reopen':'done';
  try {
    const result=await post('/api/shared-tasks/'+action,{upstreamId:task.upstreamId,listId:task.listId,etag:task.etag});
    const updated=result.task;
    const extra=sharedExtras().find(x=>x.list.id===task.listId);
    if(extra){extra.open=extra.open.filter(t=>t.id!==task.id);if(updated.status!=='Done')extra.open.push(updated);}
    else{
    S.sharedTasks.open=S.sharedTasks.open.filter(t=>t.id!==task.id);
    for(const d of Object.keys(S.sharedTasks.doneOn))S.sharedTasks.doneOn[d]=S.sharedTasks.doneOn[d].filter(t=>t.id!==task.id);
    if(updated.status==='Done'){const d=updated.done||today();(S.sharedTasks.doneOn[d]||=([])).push(updated);}else S.sharedTasks.open.push(updated);}
    S.sharedTasks.at=Date.now();save();toast(action==='done'?'Shared task completed':'Shared task reopened');
  } catch(e){S.status.sharedTasks={ok:false,at:Date.now(),message:e.message};save();toast('Could not confirm the shared task update. Refresh before retrying: '+e.message);}
  finally{sharedPendingTasks.delete(task.id);render();}
}
function openSharedTask(task) {
  openSheet(`<h2>${esc(task.title)}</h2><p class="muted">Shared · Google Tasks${task.due?' · '+esc(shortDate(task.due)):''}</p>${task.notes?'<p>'+linkify(task.notes)+'</p>':''}<div class="row" style="margin-top:14px;flex-wrap:wrap"><button class="btn day" id="sharedDone" ${sharedTaskEditable()?'':'disabled'}>${task.status==='Done'?'Mark not done':'Mark done'}</button>${task.url?'<a class="btn" href="'+esc(task.url)+'" target="_blank" rel="noopener">Open in Google Tasks</a>':''}<button class="btn" id="sharedClose">Close</button></div>`);
  $('sharedClose').onclick=closeSheet;$('sharedDone').onclick=()=>{closeSheet();toggleSharedTask(task);};
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='shared-settings'){go('settings');const el=$('sec-shared');if(el){el.open=true;el.scrollIntoView({block:'start'});}}
  if(a==='shared-refresh')loadDay(viewDate);
  if(a==='agenda-refresh')refreshAgenda(viewDate);
  if(a==='shared-check')sharedConnectionCheck();
  if(a==='shared-connect')connectSharedGoogle();
  if(a==='shared-lists')chooseSharedList();
  if(a==='add-task-list')openAddTask({list:b.dataset.lid});
});

/* ---------- boot ---------- */
applyTheme();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { /* app works without it */ });
}
render();
// Home-screen shortcuts (press and hold the app icon): ?new=task and ?new=event open the matching sheet straight away; ?new=review opens the Review tab.
{
  const q = new URLSearchParams(location.search).get('new');if(q==='class'){history.replaceState(null,'',location.pathname);go('sports');sportsClassForm();}
  if (q === 'task' || q === 'event' || q === 'review') {
    history.replaceState(null, '', location.pathname + '?source=pwa'); // a refresh must not open it again
    if (q === 'review') { go('review'); }
    else setTimeout(() => { if (q === 'task') openAddTask(); else openEventForm({ date: today() }); }, 0);
  }
}
{ const qp = new URLSearchParams(location.search);
  if (qp.has('demo') && !S.demo) loadDemo();
  if (qp.has('opencheck')) dayCheckOpen = true;
  if (qp.has('opencheck')) setTimeout(() => { const el = document.getElementById('dayCheckDetails'); if (el) (el.closest('.card') || el).scrollIntoView({ block: 'start' }); }, 300);
  if (qp.has('demo') || qp.has('opencheck')) render(); }
lockCheckSupport();
// Coming back from the alarm app reloads this page. If the day's data is only minutes old, do not fetch it all again.
const quickReturn = alarmReturn && !!S.cache[viewDate] && Date.now() - S.cache[viewDate].at < 10 * 60 * 1000;
if (!quickReturn) refreshMadridWeather();
SharedBackup.auto('myday', () => (Object.keys(S.reviews).length || Object.keys(S.sports.plans).length ? backupObject(!!S.settings.backupHoldings) : null));
if (!quickReturn) loadIntake(30);
if (quickReturn) recoverAgenda();
if (connected() && !quickReturn) {
  loadDay(viewDate); loadInbox(); loadPrices();
  if (!Object.keys(S.health).length) syncHealth(30); else if (Date.now() - S.healthAt > 30 * 60 * 1000) syncHealth(7);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  refreshMadridWeather();
  const rolled = rollDay();
  if (rolled && !$('overlay').innerHTML) { render(); if (connected()) loadDay(viewDate); }
  if (!connected() || $('overlay').innerHTML) return;
  const d = view === 'review' ? reviewDate : viewDate, c = S.cache[d];
  if ((view === 'today' || view === 'review') && (!c || Date.now() - c.at > 5 * 60 * 1000)) loadDay(d);
  else recoverAgenda();
  if (view === 'inbox' && (!S.inbox || Date.now() - S.inbox.at > 5 * 60 * 1000)) loadInbox();
});
function recoverAgenda(){
  if(!connected()||document.hidden||$('overlay').innerHTML||view!=='today')return;
  const d=viewDate,c=S.cache[d],status=agendaStatus(d);
  if(navigator.onLine!==false&&(!c||status?.ok===false||Date.now()-c.at>5*60000))refreshAgenda(d);
}
window.addEventListener('online', recoverAgenda);
setInterval(() => { if (view === 'portfolio' && !document.hidden && !$('overlay').innerHTML) loadPrices(); }, 5 * 60 * 1000); // keeps prices fresh while the page is open
setInterval(() => {
  if (!document.hidden) refreshMadridWeather();
  const rolled = rollDay();
  if ($('overlay').innerHTML) return;
  if (rolled) { render(); if (connected()) loadDay(viewDate); return; }
  if (!document.hidden && (refreshRenderPending || (view === 'today' && viewDate === today()))) renderAfterRefresh();
}, 60 * 1000); // keeps the now-line and "next" label current, and retries a deferred redraw

// Republish verified Sports layout after a stalled hosting build.

# My Day

A small personal app for an Android phone. One screen for the day, plus a review afterwards.

- **Day:** a week strip, then your to-dos and a timeline of the day with meetings and timed tasks. Tap a meeting for a brief: who is invited, the description, **who they are in your Notion CRM**, recent email with them, and your private prep notes. Tap an empty slot or the **+** button to add an event, a task or a meeting note.
- **Readiness for training (1 to 10):** a card at the top of today. It scores last night's sleep (35%), HRV (25%), resting heart rate (25%) and the last two days' training load (15%), each against your own 28-day normal, so it needs about a week of data to learn you. About 7 is an ordinary day; 8 to 10 means good to go hard, 4 to 5 keep it light, 1 to 3 rest. Skin temperature, breathing rate or blood oxygen well off your normal hold the score at 5 at most. Tap the card to see each part. It is a rule of thumb from your own numbers, not medical advice.
- **Inbox:** your unread mail from the main (Primary) inbox, newest first, with sender, subject and a preview. Social (LinkedIn and similar), promotions, updates and forums are left out. Mail from people in your CRM is marked. Tap a mail to open it in Gmail, or **+ Task** to turn it into a Notion task linked to the sender.
- **Day screen:** a **Check-in** line that is always visible (readiness, steps and calories burned so far, glasses of water, with big **+ 💧 Water** and, once you have ticked **Drinking alcohol**, **+ 🍺 Beer** buttons under it, so you can count without opening anything); tap it for the readiness detail, sleep and the counters. Under it **Next up** lists the next three meetings, then your to-dos (five rows, then *Show more*), then the agenda. Steps and calories come from Google Health, the same connection as sleep and readiness.
- **Quick counters:** a slim box on the day screen (tap its line to open or close it; closed, it still has a **+💧** button). Tap **Water** for each glass (a glass is 250 ml), tick **Drinking alcohol** to get Beer, Wine, Long drink and Shot counters (they stay hidden until it is ticked), and tick **Travelling** or **Ill or injured**. Ill or injured holds the readiness score at 5. It works for today and past days, and it edits the same entry the Review tab shows for that date, so the two always agree. Review also has the same counters plus **Had sex** (Review only). All of it is saved in that day's entry on the phone, and History compares mood on days with and without each.
- **Review:** log the day, usually next morning: mood, energy, sport (Run, Walk, Gym, Golf, Tennis, Padel), what it was about, tick boxes for **alcohol** and **sex**, what happened. History shows mood over time and simple patterns against sleep, sport, steps and alcohol. Everything stays on your phone.
- **Portfolio** (under More): your crypto holdings with live prices from CoinMarketCap, like the CoinMarketCap app: price and 24 h change per coin, value, amount, and a total. **Hide amounts** blanks the numbers on screen. The amounts you hold are typed or pasted into the app and stay on your phone; only prices come from CoinMarketCap.
- **More:** start a **new meeting note** in your Notion Meetings database, open the Meetings and Task databases in Notion, open **Pocket CRM** (your contacts app) and the **LinkedIn** app, the installed **Racket Rankings** app, Portfolio, History and Settings. On Android the two app buttons ask the phone to open the app itself (the installed Pocket CRM, by its Android package name `org.chromium.webapk.a5bf4b8d4443f6622_v2`, and the LinkedIn app) and fall back to the web page when it is not installed. If Pocket CRM is ever installed again, its package name can change: look it up at `chrome://webapks` in Chrome and update `POCKET_CRM_PACKAGE` in `index.html`.

It has no server of its own. It talks to the **Worker from the Calorie tracker repo** (`worker/` there), which holds the Google connections and the Notion token. Both apps share one Worker address and one app key. This app lives in its own GitHub organisation (`MyDayAppMH`), so the Worker's `ALLOWED_ORIGIN` lists both web addresses.

| Part | Where it lives |
|---|---|
| The app (`index.html`, `manifest.webmanifest`, `sw.js`, icons) | GitHub Pages, this repo, `main` / root |
| Worker (`/api/calendar`, `/api/calendar/add`, `/api/mail/*`, `/api/tasks`, `/api/brief`, `/api/meetings/new`, `/api/crypto/*`, `/api/days`) | Cloudflare, deployed from the Calorie tracker repo |

**No personal data is stored in this repo.** Reviews and notes live in the phone's browser storage, along with a recent copy of your calendar, tasks and unread-mail list so the app opens fast.

## One-time setup

### 1. Google Cloud: Calendar and Gmail
1. <https://console.cloud.google.com> → your project → **APIs & Services → Library**. Enable **Google Calendar API** and **Gmail API**.
2. **OAuth consent screen → Data Access → Add or remove scopes**. Under "Manually add scopes" add these, then **Update** and **Save**:
   ```
   https://www.googleapis.com/auth/calendar.readonly
   https://www.googleapis.com/auth/calendar.events
   https://www.googleapis.com/auth/gmail.readonly
   ```
3. In **My Day → Settings → Connect Google (Calendar and Gmail)**, sign in and approve all three. This login is separate from Google Health on purpose: the Health API refuses any login that also carries a calendar or Gmail permission. Health stays connected from **Calorie tracker → Settings → Connect Google Health**.

`gmail.readonly` is what Google calls a restricted permission. For your own account as a test user it works, with an "unverified app" warning and the 7-day reconnect that applies while the consent screen is in Testing. My Day never sends, deletes or changes mail.

### 2. Notion: let the Worker read and write your databases
1. Notion → *Settings → Connections → Develop or manage integrations* → use the integration Pocket CRM uses, or create an **internal** one with *Read content*, *Update content* and *Insert content*.
2. Connect it (••• → *Connections*) to the **Task Database**, the **Work CRM** page (People and Companies sit under it) and the **Meetings** database if it is not under Work CRM.
3. In a Terminal, from the `worker` folder of the Calorie tracker repo (the token is typed there, never in chat):
   ```bash
   npx wrangler secret put NOTION_TOKEN
   npx wrangler deploy
   ```
   `NOTION_TASKS_DB`, `NOTION_PEOPLE_DB` and `NOTION_MEETINGS_DB` are already in `wrangler.toml`.

### 3. CoinMarketCap prices (for the Portfolio, optional)
1. Make a free account at <https://pro.coinmarketcap.com> and copy your API key from the dashboard (the free Basic plan is enough: the app asks at most about once a minute while the Portfolio is open).
2. In a Terminal, from the `worker` folder of the Calorie tracker repo (type the key there, never in chat):
   ```bash
   npx wrangler secret put CMC_API_KEY
   ```
3. In **More → Portfolio**, tap **Paste a list** (one coin per line, like `HYPE 169.5`) or **+ Add coin**. A ticker can belong to several coins, so the app shows the candidates, best-ranked first, and you pick.

### 4. Install and connect
1. Open `https://mydayappmh.github.io/My-Day/` in Chrome, reload twice, then **⋮ → Install app**.
2. **Settings:** paste the Worker address (`https://calorie-tracker.matthias-homan.workers.dev`) and the same app key you use in Calorie tracker. **Save**, then **Check connection**. You want Calendar and Gmail connected (including adding events), Health connected, Notion and the Meetings database set up.
3. **Refresh everything**, then open **Day**.

## Using it
- **Week strip:** tap a day to see it, ‹ › move a week. Today is outlined. **Today** brings you back. **Swipe left or right** on the Day tab to move between days. **Settings → Display** can show Mon to Fri only (a weekend day always shows all seven).
- **To-dos** are in a collapsible card: overdue and due today first, the rest under "more". Tasks with a due *time* also appear on the timeline. Tick a task and it is marked Done in Notion, with Undo. Backlog and Done are left out, like your Notion views.
- **Add:** the **+** button offers New event, New task and New meeting note. Tapping an empty slot on the timeline starts an event at that time. An event with guests sends them an invitation; one without guests emails nobody. A task's sheet has **Block time**, which prefills an event.
- **Meeting notes:** from a meeting's sheet, **New meeting note** creates a page in your Notion Meetings database with the meeting's name, date and time, and the attendees who are in your CRM, then offers **Open in Notion**. From the **+** menu or **More** it creates a blank note for now.
- **Portfolio:** tap a coin to change the amount or remove it. If a price looks wrong, it is probably the wrong coin for that ticker: remove it and add the right one. Your amounts are in the backup file too, so keep that file private.
- **Inbox filters:** All, From CRM, Starred, Last 2 days. **Tap a mail** to read it right there (quoted history is cut, long mails are shortened, attachments are listed). **Open in Gmail** is one tap away. Reading in My Day does not mark the mail as read in Gmail, and the text is not saved on your phone.
- **Review:** the date defaults to yesterday before noon. Everything saves as you type. "Add meetings and tasks to my notes" pastes that day's meetings and completed tasks into your text.
- **Shared backup (Settings → Shared backup (Notion)):** saves My Day into the Notion database **App backups** through your Pocket CRM service, next to the same backup of Racket Rankings and Pocket CRM, so one place shows when each app was last saved. Enter the Pocket CRM access token once. It then backs up by itself once a day when you open the app, and **Restore My Day** adds back whatever is missing or newer in the backup (it never deletes). The backup holds reviews, counters, prep notes and tags; portfolio amounts only if you tick the box; never the connection or keys. The last three backups of each app are kept.
- **Supplements (Review tab):** one slim line (`Supplements 3/7 · 🔥4` with a **Took all** button; tap the line to open the individual buttons) for what you take (Omega 3, Curcuma, Magnesium, Vitamin D, Q10, Vitamin C, Longevity Mix to start with): tap each one, or **Took all**. It shows how many you took and a streak of days with all of them. Edit the list in Settings → Your supplements. History shows how many days you took each one and compares mood on days you took all of them. The list and the ticks are part of the backup.
- **Dictation (Review tab):** a **🎤** button inside the *What happened* and *Best moment* boxes. Tap it, speak, and your words are written into the field (new sentences get a capital letter); it keeps listening through pauses until you tap **■ Stop**, leave the screen or two minutes pass. It uses Chrome's own speech recognition, which sends the audio to Google to make the text; My Day keeps only the text. Pick the language you speak in Settings → Dictation (default: the phone's language). If the microphone is blocked, the app says how to allow it. Where the browser has no speech recognition, use the microphone on your keyboard instead.
- **Say or type it (the round + button → 🎤 Say or type it):** one sentence becomes a task or an event, for example “call the bank tomorrow at 4” (a task due tomorrow 16:00) or “lunch with Tom Friday 1pm for an hour” (an event 13:00 to 14:00). Tap the 🎤 and speak, or type. A preview shows the title, day and time and whether it is a **Task** or an **Event** (tap to switch); **Add task / Add event** saves it, **More options** opens the normal form filled in. It understands today, tomorrow, weekdays (*Friday* means the coming one, *next Friday* the one in the next week), *in 2 days*, dates like *24 november*, *the 15th* or *25/12*, times like *4pm*, *at 9:30*, *noon*, *half past 3*, *in 2 hours*, *this evening*, ranges (*1 to 2pm*) and lengths (*for 90 minutes*), in English with the basics of Spanish and German. If it cannot find a day it uses today (or tomorrow if the time has passed) and says so. Words like lunch, dinner, coffee, meeting, dentist or a length make it an event; the rest are tasks. A timed task is sent with its time; if your task service only accepts a day, the time is kept in the task's notes. Nothing leaves the phone except the final task or event.
- **Compact layouts:** on Review the travel, ill and sex ticks sit two per row, and long explanations are behind a small **ⓘ** (tap to show). **Settings** is split into collapsible sections (Connection, Display, Tags, Supplements, Dictation, App lock, Backup, Your data, About), each with a one-word status, with jump buttons at the top; it remembers which ones you opened.
- **Sleep chart:** tap the readiness score on the Day screen and scroll to *Sleep, last 14 nights*: one stacked bar per night (deep, REM, other sleep), a line at 8 hours and the averages.
- **App lock (Settings → App lock):** locks **Review, History and Portfolio** with the phone's fingerprint or screen lock (WebAuthn). It also hides alcohol, travel and illness on the Day screen and the portfolio line; Day, Sports and More stay open. It locks again after the time you choose, and the lock is never part of a backup. It is a gate on this phone only, it does not encrypt what the browser stores. *Can't unlock? Remove the lock* removes it without touching your data.
- **Reading:** a **Reading** tag on the Review (a normal tag; there is no link to the Library app's data).
- **Mail:** there is no Inbox tab; mail is only fetched when the Inbox view is opened.
- **Home-screen shortcuts:** press and hold the My Day icon on the phone for **New task**, **New event** and **Review**; the first two open their form straight away, Review opens the Review tab. (Android updates an installed app's shortcuts when it next checks for changes, which can take a day; reinstalling the app makes it immediate.)
- **Settings → Theme:** Dark (default), Light, or Match phone. **Export backup** saves reviews and prep notes; do this before changing the app's web address.

## Not yet verified
Tested with simulated Google, Gmail and Notion, and in a phone-sized browser. **Not** tested against your real accounts: the Calendar and Gmail replies, creating events and Meet links, the Notion property names, the Meetings database id (a wrong one shows as "could not find database"), matching senders and attendees by email (Notion may treat `contains` as case-sensitive), whether Gmail links open the Gmail app on the Pixel, installing, and the service worker.

## Wake-up alarm (MyDay Alarm app)
The Wake up card hands a time to the **MyDay Alarm** Android app. There is no other path: the MacroDroid webhook and the "Alarm path" setting are gone.
- **Not paired:** a tap opens the app with only the proposed time (`intent://propose?t=HH:mm`, package `com.mydaycompanion.alarm`). You confirm the next date, time and time zone there. MyDay says "Opened alarm app ... Check in app", never "Armed".
- **Paired (no tap in the app):** open MyDay Alarm and tap **Pair with MyDay** once. The app creates a random key and opens MyDay with it in the address fragment (`#pair=...`, which a browser never sends to a server). MyDay stores it on that phone only and removes it from the address. From then on a tap sends `...?t=HH:mm&k=KEY`; the app sets the wake-up itself, replacing the previous wake-up, and posts a notification saying what it set. The key is never in the fallback address, a backup or an export. **Settings → Alarm → Forget pairing** removes it; resetting in the app invalidates it. A link without the right key still only asks.
- **Confirmation (paired):** MyDay cannot read the alarm app, so the app answers. After a direct set it opens MyDay with a signed address (`#alarm=state.trigger.time.mac`; HMAC-SHA256 keyed with the pairing key, key not included). MyDay checks the signature and that the answer is under 10 minutes old, then shows "Alarm set for Fri 18 Dec, 07:00 - Confirmed by MyDay Alarm at HH:mm". An unsigned, forged, stale or wrong-key address is ignored. Without a verified answer MyDay says only "Sent HH:mm to your alarm app", never "Armed".
- **Check:** if you change or cancel the wake-up inside the alarm app, MyDay cannot know until you tap **Check** on the card. Check opens the alarm app for a moment, which replies with the same signed answer ("No wake-up is set" after a cancel). The card always shows when it was last confirmed.
- Coming back from the alarm app reloads the page (it is how the answer arrives). MyDay scrolls back to the Wake up card and does not refetch data that is under 10 minutes old.
- **Cancel from MyDay (alarm.5):** the alarm app's answer now lists every upcoming alarm (`#alarms=<time>.<list>.<mac>`, same signing; list = kind letter + alarm time, e.g. `w...` wake-up, `t...` tennis). The Wake up card shows them, each with **Cancel**. The first tap changes it to "Tap again to cancel", a second tap within 5 seconds sends `intent://cancel?k=KEY&t=<alarm time>`; the app cancels that one alarm silently, posts "Alarm cancelled by MyDay", and answers with the new list. Wrong key, unknown time, or an alarm already gone changes nothing. A tennis alarm cancelled this way stays cancelled (automatic arming will not bring it back). MyDay still accepts the older single-alarm answer.
- **Open alarm app** only opens the app (`intent://open`). It sends no time and never changes an alarm. (Before build `2026-12-17.alarm.3` it re-sent the last time, which replaced your alarm.)
- If the app is missing or turned off, MyDay says nothing was set and points to the Clock app.
- MyDay makes no network call for an alarm. The app works offline.
- **Upgrading:** the first time this version loads, it forgets the old webhook link, the old path switch and any old "Requested ..." record stored on that phone. Quick times and everything else are kept. To go back to MacroDroid you would have to paste its link again.
- Code: `alarm-link.js`. Tests: `node --test tests/`.


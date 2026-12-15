# Lead Hammer

A lead/job tracker board (New Lead → Bid → Won/Lost → In Progress → Completed → Paid), rebuilt
as a self-hosted app with a real backend instead of client-side `window.storage`.

- **Server:** Node.js + Express + SQLite (`better-sqlite3`), one API for leads + auth
- **Client:** React (Vite build), same board UI as the original component
- **Auth:** two shared passcodes (editor / viewer), verified server-side, session kept in an
  httpOnly cookie — no client can grant itself edit access the way the original demo did
- **Data:** a single SQLite file on disk (`leads.db`) — back it up like any file, no external
  database service required

## Project layout

```
lead-tracker/
  server/   Express API + SQLite
  client/   React app (Vite)
  Dockerfile
  docker-compose.yml
```

## Local development

Requires Node 20+.

```bash
cd lead-tracker
cp .env.example server/.env   # fill in SESSION_SECRET, OWNER_PASSCODE, VIEWER_PASSCODE
npm install --prefix server
npm install --prefix client

# terminal 1
npm run dev --prefix server

# terminal 2
npm run dev --prefix client
```

Open the client dev server URL (Vite prints it, typically http://localhost:5173). It proxies
`/api` requests to the Express server on port 4000, so both need to be running.

## Running with Docker (recommended for deploying)

1. Copy `.env.example` to `.env` and fill in real values:
   - `SESSION_SECRET` — generate with `openssl rand -hex 32`
   - `OWNER_PASSCODE` — shared with whoever should be able to add/edit/delete leads
   - `VIEWER_PASSCODE` — shared with anyone who should only be able to look
2. Build and run:

   ```bash
   docker compose up -d --build
   ```

3. Visit `http://<host>:4000` and sign in with one of the passcodes.

The `data/` folder (mounted as a volume) holds `leads.db`. Back that file up periodically —
it's the only copy of your data.

## Deploying to Render

A `render.yaml` Blueprint at the repo root already describes the service: Docker build from
`lead-tracker/`, a persistent 1GB disk mounted at `/app/data` (so `leads.db` survives restarts
and redeploys), and the `SESSION_SECRET`/`OWNER_PASSCODE`/`VIEWER_PASSCODE` env vars. This
requires Render's **Starter plan** ($7/mo) — the free tier doesn't support persistent disks, so
the database would get wiped on every redeploy or restart on free.

1. In the Render dashboard: **New +** → **Blueprint**.
2. Connect the `seantaylor101/rhxutah-website` GitHub repo (install the Render GitHub App if it
   asks, and grant it access to this repo).
3. Render reads `render.yaml` and shows the `rhx-lead-tracker` service it's about to create —
   confirm it.
4. It'll pause on `OWNER_PASSCODE` and `VIEWER_PASSCODE` (marked `sync: false`, so they're not
   stored in git) — fill in two different secret values. `SESSION_SECRET` is generated for you
   automatically.
5. Click **Apply**. Render builds the Docker image and deploys. First build takes a few minutes.
6. Once it's live, open the service URL and sign in with the `OWNER_PASSCODE` you set.

Any future push to the branch Render is tracking auto-redeploys. The disk persists across those
deploys — only deleting the disk itself in Render's dashboard would lose the data.

## Deploying elsewhere (Railway, Fly.io, a VPS, etc.)

All of these work the same way with this repo, since it's one Dockerfile:

1. Point the platform at this repo/folder (`lead-tracker/`) and let it build the `Dockerfile`.
2. Set the environment variables from `.env.example` (`SESSION_SECRET`, `OWNER_PASSCODE`,
   `VIEWER_PASSCODE`) in the platform's dashboard.
3. Attach a **persistent disk/volume** mounted at `/app/data` — without this, the SQLite file
   is wiped on every redeploy. (Railway: "Volumes"; Fly.io: `fly volumes create`.)
4. Deploy. The container serves both the API and the built frontend on the same port
   (`PORT`, default 4000), so there's nothing else to configure — no separate frontend host,
   no CORS setup.

## House measuring (step 1: wall map + photo capture)

Open a lead → **Measure house**. Code lives in `client/src/measure/`, `server/src/routes/measure.js`,
`server/src/measure/`, and `shared/houseGeometry.js` (geometry used by both sides, so the phone
can sort photos onto walls offline with the same math the server uses).

1. **Wall map.** The address is looked up through Google: the building outline (squared up),
   the side with the front entrance, and roof pitch from the Solar API. The outline is the
   *roof edge* seen from above, so walls are drawn inset by the overhang (default 16", adjustable).
   Corners can be dragged, added, or squared up by hand.
2. **Walk-around.** Like HOVER: 8 guided shots — one centered on each side and one off each outside
   corner — shown as a 3×3 grid (front at the bottom). The camera steps through them in walking
   order, marks where to stand on the mini-map (`slotTargets` in `shared/houseGeometry.js`), and
   lets any shot be skipped, retaken, or uploaded instead. A guided shot's wall comes from its slot,
   so it never needs checking. Extras are optional and assigned by sensors as below.
3. **Capture.** An in-app camera that saves, with every photo, the phone's GPS, compass
   heading, tilt, and lens. Each photo is auto-assigned to a wall by casting a few hundred
   sight lines jittered by the phone's own reported GPS/compass accuracy and counting which wall
   they hit first. Photos under 70% confidence go in a **Check these** list; tapping a wall on the
   camera's mini-map locks the next shots to it (the fix for tight side yards, where GPS error is
   wider than the yard). Back-to-back shots of the same wall share a `sweepId` so the measurement
   engine can stitch overlapping shots.
4. **Offline.** Every photo is written to IndexedDB the moment it's taken and deleted there only
   after the server confirms it. Uploads retry on their own with backoff; each photo carries an
   id made on the phone, so a retried upload is never saved twice. The last wall map is cached on
   the phone too. Caveat: the app itself still needs signal to *open* — start the measure screen
   before walking into a dead zone.

5. **Create report.** `server/src/measure/report.js` runs in the background: Claude (`claude-opus-5-5`,
   `server/src/measure/vision.js`) marks up each photo with structured output — every visible wall's
   four corners at base and eave, gable peak, cladding regions, and each window/door's corners, in
   pixels. It never estimates sizes. `shared/facadeGeometry.js` does the measuring: from a wall's four
   corners and the camera's focal length it recovers the wall's true width-to-height ratio (Zhang & He
   rectangle method), scales it by the satellite wall width, and maps everything else on the wall
   through the resulting homography. Heights are weighted toward square-on views (angled views are
   far more sensitive to lens error); openings and materials come from the single best view so
   nothing is counted twice. Markups are cached per photo + wall list, so a re-run only pays for what
   changed. Needs `ANTHROPIC_API_KEY`; roughly $0.50–1.50 per house at list price.

6. **Levels — automatic.** On lookup (and before a report, for houses set up earlier) the server
   reads Google's roof height map (Solar API `dataLayers`: DSM + roof mask, `server/src/measure/dsm.js`)
   and `shared/levels.js` finds the levels on its own: roof at two-story height whose edges are the
   house's outer eaves or a step down onto a lower roof is the second story (`upperOutline`, blue on
   the wall map); a tall one-story ridge slopes smoothly into the rest of the roof and is ignored.
   The upper roof is then grown down its own slope, so a main roof that sweeps down to a one-story
   eave stays one roof — only a real step (a garage or porch roof) leaves walls standing on a lower
   roof. Each outside wall's story count comes from how high the roof edge above it is
   (`levels.eaves`; walls are split where that changes). The 3D view draws the roof surface itself
   (`levels.roofSurface`) with walls rising to meet it. The
   rooftop's own edge also replaces Google's building outline when they agree closely (fixes an
   outline that came out too big). Hand edits are never overwritten except by "Redo automatically".
   The photos check the result: a ground wall measured at 14 ft+ that the map called one story (or
   under 12 ft called two) is flagged in the report and its photo height used. Drawing the upper
   story by hand (`suggestUpperOutline` as a start) is only a fallback. `buildHouseModel` splits walls: stretches where the upper story
   sits flush on a ground wall become two-story walls from the ground; the rest of the upper outline
   becomes upper walls that start on top of the lower roof (with their set-back). Claude is told each
   wall's level; upper walls are measured from the roof up, and only counted if a photo shows them.
   A 3D view (`House3D.jsx`, three.js loaded on demand) shows the levels, heights, gables, openings
   and roofs to compare with the house.
7. **Checks.** Duplicate photos (same content hash) are refused; photos under 1600 px are flagged LOW.
   Openings that can't be right (a garage door off the ground, a 14 ft window, past the wall's edge)
   are shown but not deducted; doors near the base are snapped to it; double-marked openings drop.
   Each wall in a photo gets a second, zoomed-in markup pass.
8. **Benchmark.** `shared/benchmarks/house-a-hover.json` holds HOVER's numbers for benchmark house A (no address or owner kept).
   `node shared/benchmarks/run.mjs <measurement.json from Export> [report.json]` scores a wall map /
   report against it. It's a yardstick for tuning — never an adjustment applied to measurements.

Setup: one Google Maps Platform key in `GOOGLE_MAPS_API_KEY` with **Geocoding API**, **Solar
API**, and **Maps Static API** enabled. The height map is Google's "Solar API Data Layers" SKU — one
call per lookup; 1,000 a month free, about $0.075 each after that (check Google's pricing page). Without it the satellite lookup is off, but photos can
still be shot and get sorted once the map exists. Building outlines come from the Geocoding API's
`extra_computations=BUILDING_AND_ENTRANCES` option (a preview feature at time of writing).

Tests for the geometry: `node --test shared/*.test.js server/src/measure/*.test.js` (from `lead-tracker/`).

## Employee time clock & payroll

**Owner:** menu → **Employees & Payroll**.

- **Add employee** — name, hourly rate, and his own passcode (6+ characters, stored only as a salted
  hash). He signs in at the same app address with it and sees only his time clock — never leads, jobs,
  rates, or pay. "Turn off login" cuts him off immediately; his history is kept.
- **Pay week** — 7 days from the start day in Payroll settings (default Monday), midnight to midnight
  Utah time. Hours add up automatically from his punches.
- **Piece rate** — enter line items for the week. Pay = hourly wages (overtime at 1.5x after 40 hrs);
  if piece rate beats hourly wages, the difference is a bonus. In an overtime week the bonus is also
  folded into the regular rate (FLSA), shown as its own "overtime on the bonus" line.
- **Submit payroll** — saves a frozen copy and opens the phone's mail app with the report filled in,
  addressed to the payroll email from Payroll settings. Re-submitting after changes sends an update.
- **Shifts** — tap any shift to edit times, delete it, or see its GPS trail (map needs
  `GOOGLE_MAPS_API_KEY` with Maps Static API; "open in Maps" links work without it). Missed-punch
  requests from the employee show under **Needs your OK** (approve / adjust / deny) and don't count
  until approved.

**Employee:** big Clock In / Clock Out button, this week's hours, past weeks, "Forgot to clock in?
Started earlier?" (the earlier stretch goes to the owner for approval), "Forgot to clock out?"
(applies right away — it can only lower hours), and "Add a shift I missed".

**On my way (in-house crew):** Dave and Taylor's crew sees today's scheduled job above the clock,
with the customer address and an On my way button beside it. One tap records who, when, and which
visit. The button then shows that time and a second tap the same day does not record again. No GPS
and no text is sent.

**Clocking in to a job:** before Clock In, he picks the scheduled visit. It starts on today's visit
for his crew. The shift is saved with that visit. "No specific job" still clocks in the way it
always has.

**GPS:** taken at every punch, and every ~2 min (or 100 m moved) while he's clocked in *and the app is
open on screen*. Web apps can't read location in the background or with the phone locked, and nothing
is recorded off the clock — so there's no GPS for time he wasn't clocked in. For a missed-punch request
the owner sees the closest fixes on record before and after it.

Code: `server/src/{employees,payroll}.js`, `server/src/routes/{timeclock,payroll}.js`,
`client/src/payroll/`. The daily JSON backups cover leads only; time-clock data lives in `leads.db`
on the persistent disk.

## Photo storage in Google Drive

Job photos/videos and warranty photos are shrunk on the phone before upload
(long edge 2048 px, JPEG — see `client/src/shrinkImage.js`), land on the
Render disk, and about a minute later are moved into the owner's Google Drive
under **Lead Hammer Photos/** (`server/src/mediaStore.js`). The app streams
them back from Drive when viewed. Deleting a photo in the app moves the Drive
copy to Drive's trash (recoverable for 30 days). Measurement photos stay on
the Render disk. Until Drive is connected, everything stays on disk as before.

One-time setup:

1. In [Google Cloud Console](https://console.cloud.google.com/), create a
   project (or use an existing one) and enable the **Google Drive API**.
2. **Google Auth Platform → Branding / Audience**: set up the consent screen.
   With a Google Workspace account choose **Internal**. Otherwise choose
   External and click **Publish app** — an External app left in "Testing"
   has its access expire every 7 days.
3. **Data access**: add the scope `https://www.googleapis.com/auth/drive.file`
   (the app can only see files it creates itself).
4. **Clients → Create client → Web application**. Add this authorized
   redirect URI (Settings → Google Drive in the app shows the exact one):
   `https://rhxutah-website.onrender.com/api/drive/callback`
5. In Render, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from that
   client, and let it redeploy.
6. In the app (owner login): **Settings → Google Drive photo storage →
   Connect Google Drive**, and sign in with the Google account whose Drive
   should hold the photos. Existing photos start moving right away.

## Changing passcodes

Update `OWNER_PASSCODE` / `VIEWER_PASSCODE` in your environment and restart the app. Existing
sessions stay valid until they expire (30 days) or the browser cookie is cleared — for an
immediate cutoff, also rotate `SESSION_SECRET`, which invalidates every existing session.

## API summary

| Method | Path              | Access | Purpose                                   |
|--------|-------------------|--------|--------------------------------------------|
| POST   | /api/auth/login   | public | exchange a passcode for a session cookie   |
| POST   | /api/auth/logout  | any    | clear the session cookie                   |
| GET    | /api/auth/me      | viewer | current role                               |
| GET    | /api/leads        | viewer | list leads (also sweeps paid → archive)    |
| POST   | /api/leads        | owner  | create a lead                              |
| POST   | /api/leads/:id/move | owner (viewer may move progress→completed) | move a lead to a new stage |
| PATCH  | /api/leads/:id    | owner  | edit name / createdAt / startDate / revenue / address / etc. |
| PUT    | /api/leads/:id/scope-of-work | owner | replace the won-job scope-of-work checklist |
| PATCH  | /api/leads/:id/scope-of-work | viewer | check/uncheck one checklist item           |
| PATCH  | /api/leads/:id/job-details | viewer (instructions + adding/removing pick-ups are owner-only) | job profile: instructions, materials ordered per sub/PM, pick-ups, special equipment |
| POST   | /api/settings/material-suppliers | viewer | permanently add a new supplier to the materials-ordered picker |
| POST   | /api/leads/:id/media | viewer | upload job-profile photos/videos (multipart `media`, 100MB/file) |
| DELETE | /api/leads/:id/media/:mediaId | owner | delete one job-profile photo/video |
| PUT    | /api/leads/:id/media/:mediaId/measure | viewer | replace a photo's ruler calibration + measurement lines |
| POST   | /api/leads/:id/share | owner | create/regenerate a public no-login share link for a job |
| DELETE | /api/leads/:id/share | owner | turn off a job's share link |
| GET    | /api/share/:token | public | a share link's job instructions, photo/video references, and special equipment |
| POST   | /api/leads/:id/payees | owner | add a sub/PM being paid on this job |
| PATCH  | /api/leads/:id/payees/:payeeId | owner | edit a payee's name/role/agreed amount/instructions |
| DELETE | /api/leads/:id/payees/:payeeId | owner | remove a payee |
| GET    | /api/leads/:id/payees/:payeeId/pdf | owner | a one-page PDF for that sub/PM: customer, address, their agreed amount, their instructions, every job photo |
| POST   | /api/leads/:id/payees/:payeeId/payments | owner | record a payment (amount, method, date required) |
| DELETE | /api/leads/:id/payees/:payeeId/payments/:paymentId | owner | remove a logged payment |
| DELETE | /api/leads/:id    | owner  | delete a lead                              |
| GET    | /api/measure/lead/:leadId | viewer | measuring project, derived walls, and photos for a lead |
| POST   | /api/measure/lead/:leadId/lookup | viewer | address → Google building outline, front side, roof pitch |
| PUT    | /api/measure/lead/:leadId/outline | viewer | edit roof outline / overhang / front side |
| GET    | /api/measure/lead/:leadId/satellite.jpg | viewer | proxied satellite image (keeps the API key server-side) |
| POST   | /api/measure/lead/:leadId/photos | viewer | upload one measuring photo + its sensor readings (idempotent by `clientId`) |
| PATCH  | /api/measure/photos/:id | viewer | pin a photo to a wall, or `wallId: null` for automatic |
| DELETE | /api/measure/photos/:id | owner | delete a measuring photo |
| POST   | /api/measure/lead/:leadId/roof | viewer | re-read Google's roof planes (heights, extents) |
| POST   | /api/measure/lead/:leadId/levels | viewer | find levels + outline from the height map again (`reset: true` replaces hand edits) |
| GET    | /api/measure/lead/:leadId/upper-suggestion | viewer | starting upper-story outline from the roof planes |
| POST   | /api/measure/lead/:leadId/report | viewer | start a measurement report (background) |
| GET    | /api/measure/lead/:leadId/report | viewer | latest report: status, progress, result |
| GET    | /api/measure/lead/:leadId/export.zip | viewer | photos + measurement.json in one zip |
| GET    | /api/schedule | viewer | every crew's lane (with phone/email), each crew visit with dates and started/done, and the "Needs you" list |
| POST   | /api/schedule/crews | owner | add a crew or sub: `name`, `kind` (`inhouse`/`sub`), `workDays`, `trades`, optional `phone`, `email` |
| PATCH  | /api/schedule/crews/:id | owner | edit any of those fields (leave a field out to keep it; send `""` to clear phone/email) |
| DELETE | /api/schedule/crews/:id | owner | remove a crew (its jobs are re-assigned automatically) |
| POST   | /api/schedule/crews/:id/off-days | viewer | rain day / day off / sub booked elsewhere: `{ date, off }` |
| PATCH  | /api/schedule/pieces/:id | viewer | change one crew visit: `crewId`, `startDate`, `days`, `locked`, and optional `parts` (split the visit by trade). Saves that visit only — it does not rerun the scheduler or move any other job's dates |
| POST   | /api/schedule/pieces/:id/move | viewer | move a visit `up`, `down` or to the `front` of its crew's line |
| POST   | /api/schedule/pieces/:id/started | viewer | mark a crew visit started |
| POST   | /api/schedule/pieces/:id/done | viewer | mark a crew visit done |
| POST   | /api/schedule/jobs/:leadId/confirm | viewer | "the customer's been told": lock the dates, Won → Scheduled |
| GET    | /api/activity/log | viewer | lead/warranty stage-move history            |
| GET    | /api/clock/status | viewer, bot key (GET only) | clock-in/out, the visit each shift is tied to, and on-my-way events for one Utah day. Writes nothing |
| GET    | /api/schedule/snapshot | viewer, bot key | same schedule as GET /api/schedule, from stored dates, plus job notes, sub instructions, hours, materials pickup, and customerNotifiedAt. Writes nothing |
| PATCH  | /api/schedule/pieces/:id/details | viewer, bot key | set one visit's hours and materials-pickup flag. Does not move dates |
| POST   | /api/schedule/pieces/:id/customer-notified | viewer, bot key | set or clear `customerNotifiedAt` on one visit. Writes only that column |
| POST   | /api/timeclock/on-my-way | employee | in-house crew: record one on-my-way tap for a visit (`pieceId`). A second tap that day is ignored |
| GET    | /api/activity/access | owner | project-manager (viewer) app-open history |

## Bot / service login (`BOT_API_KEY`)

An assistant or script can call the API without the passcode login by sending
`Authorization: Bearer <key>`, where `<key>` is the value of the **`BOT_API_KEY`**
environment variable (set it where the other secrets live; never commit it).

- **Off by default.** If `BOT_API_KEY` is unset, or shorter than 24 characters, Bearer
  headers are ignored entirely. Generate one with `openssl rand -hex 32`.
- **Compared in constant time**, and a wrong or missing key behaves exactly like not being
  signed in (401).
- **Owner-level, but only on the job-side routes:** `/api/schedule`, `/api/leads` (job details,
  scope of work, photos, start dates, payees), `/api/warranty`, `/api/activity` and
  `/api/auth/me`. **GET `/api/clock/status`** is also allowed, and only as a read: the key cannot
  POST, punch the clock, or send On my way. Payroll, backups, Google Drive, settings, house
  measuring and the employee time clock still need the passcode login.
- **Never on those routes either:** any DELETE, payees and payee payments (and the payee PDF),
  customer share links, and starting/drafting estimates (`start-estimate`, `draft-estimate`,
  `estimate-basics`, `trade-answers`). The right key on any route it may not use gets **403**
  ("Not available to the bot key"); a wrong or missing key gets 401.
- The normal passcode/cookie login is unchanged.
- To rotate the key, change `BOT_API_KEY` and restart; the old key stops working immediately.

```bash
# read the schedule (crews, their phone numbers, every visit, what needs attention)
curl -H "Authorization: Bearer $BOT_API_KEY" https://<your-app>/api/schedule

# read clock-in/out, the visit each person is clocked to, and on-my-way taps.
# date is optional (defaults to today in Utah). This call does not write.
curl -H "Authorization: Bearer $BOT_API_KEY" "https://<your-app>/api/clock/status?date=2026-12-11"

# mark a crew visit started, then done
curl -X POST -H "Authorization: Bearer $BOT_API_KEY" https://<your-app>/api/schedule/pieces/<pieceId>/started
curl -X POST -H "Authorization: Bearer $BOT_API_KEY" https://<your-app>/api/schedule/pieces/<pieceId>/done

# split one visit across a roofing sub and a siding sub (does not move other jobs)
curl -X PATCH -H "Authorization: Bearer $BOT_API_KEY" -H "Content-Type: application/json" \
  -d '{"parts":[{"trade":"roof","crewId":"<erick-crew-id>"},{"types":["sidingFull","soffitFascia"],"crewId":"<fredy-crew-id>"}]}' \
  https://<your-app>/api/schedule/pieces/<pieceId>
```

`GET /api/schedule/snapshot` is the same shape as `GET /api/schedule` and adds, on each visit:
`instructions` (the job notes), `subInstructions` (`[{ id, name, instructions }]` for subs who have
instructions), `estimatedHours`, `materialsPickupEnRoute`, `materialsPickupLocation`,
`customerNotifiedAt`, `customerNotifiedStale` and `customerNotifiedFor`. It does not reschedule or write.

**Customer told:** marking a visit told also saves the dates and crew it had then. If the visit
later moves (new dates or another crew, by the scheduler, the office or the bot),
`customerNotifiedAt` comes back `null`, `customerNotifiedStale` is `true`, and
`customerNotifiedFor` (`{ start, end }`) says which dates the customer heard, so the bot knows to
tell them again. Moving it back makes it current again; a started or done visit never goes stale.
The bot marking a visit told does **not** lock dates or move the job to Scheduled. The office
**Confirm** ("the customer's been told") does lock dates and also marks every visit not yet
underway as told.

```bash
# record that the customer was told about this visit (writes only that timestamp)
curl -X POST -H "Authorization: Bearer $BOT_API_KEY" -H "Content-Type: application/json" \
  -d '{"at":"2026-12-11T15:30:00.000Z"}' \
  https://<your-app>/api/schedule/pieces/<pieceId>/customer-notified
```

`GET /api/clock/status` returns `{ date, crews: [{ id, name, kind, users }] }`. Each user is
`{ id, name, entries, onMyWay }`. An entry is `{ id, clockIn, clockOut, status, pieceId, leadId, job }`.
An on-my-way event is `{ id, at, pieceId, leadId, job }`. `job` is
`{ pieceId, leadId, name, address, label, start, end }` or null. Pay rates are not included.
The call does not reschedule or write.

Crews (and subs) carry an optional `phone` and `email`, edited under **Schedule → Crews & subs**.
A sub or PM added to a job (`payees`) can also carry optional `phone` / `email` through the
payee endpoints.

## Crew schedule ("Up Next")

Every won job lines up automatically; nobody has to schedule it. Logic lives in
`shared/schedule.js` (pure, tested in `schedule.test.js`), persistence in
`server/src/scheduleService.js`, API in `server/src/routes/schedule.js`, screen in
`client/src/schedule/ScheduleView.jsx`.

- **Crews** (`crews` table): each is `inhouse` or `sub`, with its own work days, days off and
  trades. Each crew is its own lane, so a sub's schedule never moves the in-house crew's.
  Created with one default in-house crew, "My Crew" (Mon–Fri, takes everything).
- **Combo jobs → crew visits** (`job_pieces` table): a job's work types (from the estimate's Work
  needed / Existing exterior answers, else the job title) are split into one visit per crew. Visits
  follow the order work happens on a house: walls (siding, stucco/stone/plaster…) → paint → gutters
  → lighting; drains wait on nothing. A crew's work is one visit unless another crew has to go in
  between. Each visit waits in its own crew's line, and can't start until the visits before it
  finish. Started / Done is per visit; the job moves to In Progress on its first start and to
  Completed when its last visit is done. Visits a person touched (date, crew, day count, started,
  or split by trade) are kept; the rest are regrouped on every reschedule, so editing the job or
  adding a sub re-sorts. A locked visit keeps its crew.
- **One visit, several crews** (`piece_parts` table): optional rows on a visit, one trade (or a
  few trades) per crew or sub. No rows means the visit stays on its single `crewId`, exactly as
  before. With rows, each part occupies only that crew's lane on the visit's dates, and conflict
  checks are per lane — a roofing sub on the same days as an in-house gutter job is not an overlap.
  Set them from the visit's **Split by trade** control, or `PATCH /api/schedule/pieces/:id` with
  `parts: [{ "trade": "roof", "crewId": "…" }, { "types": ["sidingFull", "soffitFascia"], "crewId": "…" }]`.
  Send `parts: []` to clear the split. Leaving `parts` out does not change them. The same PATCH
  does not lay the schedule out again, so a date or crew you set stays, and nobody else's dates move.
  The schedule response includes `parts` on each job (`id`, `types`, `label`, `crewId`) and, when
  a visit is split, one bar per crew. Trade keys are the ones in `shared/schedule.js` (`roof`,
  `gutters`, `sidingFull`, `soffitFascia`, `paint`, …).
- **Who gets a job:** an in-house crew that lists the trade → a sub that lists it → an in-house
  crew with no trades picked (the catch-all). Ties go to whoever's free soonest. Adding or editing a
  crew re-picks for jobs the system placed itself; a crew picked by hand (`crewLocked`) stays.
- **When:** jobs on site hold their days; `scheduleLocked` jobs keep their date (any date a person
  types, "Customer confirmed", or moving to Scheduled locks it); everything else is placed in line
  order (`queuePos`) at the earliest run of free work days that fits, never before tomorrow.
  Short jobs drop into holes in front of locked ones. Holidays (incl. Pioneer Day) are skipped.
- The server writes the chosen dates back to `leads.startDate`, so the board, Job Calendar and the
  PM's morning/evening pushes all see the same dates. It re-runs after every relevant change and
  every 5 minutes, which is also what slides unconfirmed jobs forward as days pass.
- **Needs you:** one card per job, most urgent first (the PM only sees "Started?" and materials;
  scheduling is Sean's): overlapping locked dates, a confirmed job
  whose day came (Started?), customers to text a date to (within 7 days), materials not ordered,
  and open days for an in-house crew in the next 3 weeks.

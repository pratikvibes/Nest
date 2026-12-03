# Nest Memories

> A private, paper-textured photo journal for one person: **Pratik**. Events, a timeline, a lobby for everything in between, and face-based circles. Photos and videos live in your own private Telegram channel (up to 2 GB per file), everything else in Neon Postgres. Runs free on Render.

**GitHub description (short):** *Private single-user photo and video journal. Next.js + Neon Postgres + Telegram (MTProto) storage, deployable free on Render.*

**Suggested topics:** `nextjs` `photo-gallery` `self-hosted` `telegram` `mtproto` `neon-postgres` `render` `personal-archive` `face-recognition`

---

## Contents

1. [What it is](#what-it-is)
2. [Features](#features)
3. [How it works](#how-it-works)
4. [Quick start (local)](#quick-start-local)
5. [Full setup guide](#full-setup-guide)
6. [Deploy on Render](#deploy-on-render)
7. [Keep it awake (UptimeRobot)](#keep-it-awake-uptimerobot)
8. [User guide](#user-guide)
9. [Environment variables](#environment-variables)
10. [Troubleshooting](#troubleshooting)
11. [Backups, privacy and limits](#backups-privacy-and-limits)
12. [Project layout](#project-layout)

---

## Local mode (no env needed)

If **no environment variable is attached** (none of `AUTH_SECRET`, `PRATIK_PASSWORD`, `DATABASE_URL`, `TELEGRAM_*`), Nest runs **frontend-only**: no Neon, no Telegram. Run `npm install && npm run dev` and open the site.

- Tap **N** three times on the login page. The box shows `Enter Pass : Nest#2026`; type **`Nest#2026`**.
- The library is saved in your browser (IndexedDB for data and photo/video files, localStorage for small settings). Everything works the same: events, timeline, lobby, circles, face grouping, favourites, bin, editor, zip download.
- A notice explains this on the login page, on every page, and in **Settings > Local mode** (storage use, **Back up now**, **Restore backup**, erase).
- On first use ~540 sample pictures (with events, random days, covers, favourites, circles, people, comments and a few items in the bin) (drawn in the browser) fill the nest; **Settings > Local mode > Remove sample photos** deletes them.
- Clearing site data erases the nest, and data does not move between browsers: use the backup file.
- The moment any env variable is set, local mode switches itself off and the normal Neon + Telegram setup takes over.
- AI editors (Lovable etc.): see [`LOVABLE.md`](LOVABLE.md).

## What it is

Nest is a personal archive, not a social network. There is **one account (Pratik)**, a login screen and no sign-up. You upload photos and videos, file them into **events** or **random days**, and browse them by year, month, circle or person.

- **No demo data.** A fresh install is empty.
- **No bot.** Telegram is used through your own account over MTProto, so there is no 20 MB bot limit.
- **No paid services needed.** Neon, Render and Telegram all have free tiers that are enough for a personal archive.

## Features

| Area | What you get |
| --- | --- |
| **Home** | Slideshow of featured events, recent albums, "on this day", and an all-photos river. |
| **Timeline** | Every event and random day, newest first, grouped by year and month. |
| **Events and random days** | Named events with dates and descriptions, or one auto-made album per day. Cover picture, comments, edit and delete. |
| **All photos** | Everything by year and month, with year, source and circle filters. |
| **Lobby** | A holding area for photos with no home yet. Group them into events later. |
| **Circles** | Tag photos and events with circles (family, trips, people). Optional **on-device face grouping**: name a face once and it finds that person everywhere. |
| **Favourites** | Heart photos, star events and days. |
| **Uploads** | Drag and drop, paste (Ctrl+V), or pick files. Date taken is read automatically from EXIF, video metadata or the file name. Sent in parts and retried, up to 2 GB per file. |
| **Telegram inbox** | Anything you post straight into the storage channel shows up in the Lobby automatically. |
| **Recently deleted** | 30-day bin. Restore or delete forever. |
| **Download** | Original files, or a selection as one zip. |
| **Photo editor** | Edit a picture before or after uploading. |
| **Light and dark theme** | Saved to your profile and applied on every device. |
| **Mobile friendly** | Bottom dock on phones, sidebar on desktop. |

## How it works

```
Browser ──► Next.js on Render ──► Neon Postgres   (events, days, photo records, comments, circles, profile)
                       └───────► Telegram channel (the actual photos and videos, over MTProto)
```

- **Upload:** the browser makes a 520 px preview, then sends the file in 24 MB parts. The server assembles it in a temp file and pushes it to your private channel. The message id is saved in Neon.
- **Show:** `/api/media/<id>` checks your session, then streams the bytes back from Telegram with HTTP Range support, so videos play and seek.
- **Delete:** removing an item moves it to the bin. After 30 days (or when you delete it forever) its Telegram messages are removed too.
- **Edits:** the screen updates instantly and each change is sent to `/api/ops`. If one fails you get a notice and the library reloads from Neon.

---

## Quick start (local)

Requires **Node.js 20** and the accounts described in the [full setup guide](#full-setup-guide).

```bash
git clone https://github.com/YOUR-USERNAME/NEST-MEMORIES.git
cd NEST-MEMORIES
cp .env.local.example .env.local     # fill it in
npm install
npm run dev                          # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server. |
| `npm run build` then `npm start` | Production build and server (what Render runs). |
| `npm run session` | One-time Telegram login that prints your `TELEGRAM_SESSION` string. |
| `npm test` | Runs the unit tests in `tests/`. |

---

## Full setup guide

You do this once. Collect five things: a database URL, a Telegram API ID and hash, a Telegram session string, a channel id, and your own password.

### 1. Neon (database)

1. Create a free project at <https://neon.tech>.
2. Open **Connection details** and copy the connection string (the pooled one is fine). It looks like `postgresql://user:pass@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require`.
3. That is `DATABASE_URL`. The tables are created automatically the first time the app talks to the database.

### 2. Telegram (storage)

1. Go to <https://my.telegram.org>, log in, open **API development tools** and create an app. Note the **API ID** and **API hash**.
2. In Telegram, create a **private channel**. This is your storage. Keep it private and do not post other things in it.
3. Find the channel id. It looks like `-1001234567890`. One way: forward any message from the channel to `@userinfobot` or `@getidsbot`. That is `TELEGRAM_CHAT_ID`.
4. The Telegram account you log in with must be the **owner or admin** of that channel.
5. On your own computer, run:

   ```bash
   npm install
   TELEGRAM_API_ID=123456 TELEGRAM_API_HASH=abcdef... npm run session
   ```

   Enter your phone number (with country code), the code Telegram sends you, and your 2FA password if you have one. Copy the long string it prints. That is `TELEGRAM_SESSION`.

> **Treat `TELEGRAM_SESSION` like a password.** Anyone who has it has full access to that Telegram account. Never commit it and never paste it in an issue.

### 3. Login

| Variable | Value |
| --- | --- |
| `AUTH_SECRET` | 32+ random characters that sign the login cookie. Generate one with `openssl rand -hex 32`. |
| `PRATIK_PASSWORD` | The password you will type to sign in. |

The password is checked against this environment variable only. To change it, edit the variable on Render and redeploy. If you also change `AUTH_SECRET`, every existing session is signed out.

---

## Deploy on Render

1. **Push to GitHub.** Create a repo and push this folder.

   ```bash
   git init
   git add .
   git commit -m "Nest Memories"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/NEST-MEMORIES.git
   git push -u origin main
   ```

   `.env.local` is git-ignored, so your secrets are not pushed.

2. **Create the service.** In Render choose **New + > Blueprint** and select the repo (it reads `render.yaml`). Or choose **New + > Web Service** and set:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Health check path: `/api/ping`
   - Node version: `20`

3. **Fill in the environment variables** (see the [table](#environment-variables)): `PRATIK_PASSWORD`, `DATABASE_URL`, `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `TELEGRAM_SESSION`, `TELEGRAM_CHAT_ID`. The Blueprint generates `AUTH_SECRET` for you; with a manual web service add it yourself.

4. **Deploy.** When it is live, open the Render logs and look for `[telegram] connected`.

5. **First sign-in.** Open `https://YOUR-APP.onrender.com`, follow [Signing in](#signing-in), and upload something to confirm the whole chain works.

**Updating later:** push to `main`. Render redeploys automatically (`autoDeploy: true`).

## Keep it awake (UptimeRobot)

Render's free plan sleeps after 15 minutes without traffic, and a cold start takes a while. Add a free monitor at <https://uptimerobot.com>:

- Monitor type: **HTTP(s)**
- URL: `https://YOUR-APP.onrender.com/api/ping`
- Interval: **5 minutes**

`/api/ping` is public, answers `{"ok":true,...}` and never touches Neon, so the database can still sleep. The server also pings itself every 10 minutes as a backup. Staying awake also keeps the Telegram channel watcher running.

---

## User guide

### Signing in

The login page shows only the word **NEST**. It is intentionally plain.

1. **Tap the letter N three times.** A bird flies out of the letter, the word splits open, and **Pratik** appears with a password field.
2. Type your password and press the arrow (or Enter).
3. Press **Esc**, or click outside the box while it is empty, to close it again.

Sessions last 30 days. **Sign out** is in the sidebar on desktop and the user menu at the top right on a phone.

### Navigation

- **Desktop sidebar:** Home, Timeline, Events, All photos, Circles, Lobby, Favourites, Settings, Recently deleted, the light/dark switch and Sign out, plus **Add memories**.
- **Phone:** a bottom dock holds the main pages, with the **+** button for adding photos. The rest, including Lobby, Settings and Sign out, is in the user menu at the top right.

### Adding photos and videos

1. Press **Add memories** (or **+** on a phone). You can also drag files onto the page, or press **Ctrl+V** to paste a screenshot or copied image.
2. Each file shows its **date taken** and where that came from (photo info, video info, file name, or the file's own date). Change the day or time per file, use **Same day for all**, or **Undo** back to the detected value.
3. Add an optional caption and, if you like, **Show in circles**.
4. Choose where it goes:
   - **An existing event** or **a new event** (name, dates, description).
   - **Random upload day:** each photo is filed under the day it was taken.
   - **Lobby:** no home yet. Decide later.
5. Upload. Large files are sent in parts and retried automatically.

Photos and videos only, up to 2 GB per file (a Telegram limit).

### Secret quick-upload (no login)

On the login page, **tap the letter E three times** to open an upload window that needs no password. Files go straight into your Lobby. Handy for sending photos from a device you do not want to sign in on.

> Because it needs no password, anyone who knows the trick can add files to your Lobby. They cannot see or read anything. To switch it off, set `GUEST_UPLOAD=off` on Render.

### The Lobby

The Lobby holds everything that has no event yet: uploads you sent there, the secret uploader, and anything posted straight into the Telegram channel.

- **Check Telegram** fetches new channel posts right now (otherwise it checks about once a minute).
- Tap a photo to open it. Use the small buttons on a tile to **move** it or **edit** it.
- **Select all** (or **Ctrl+A**, or Shift-click for a range), then **Move to…** an event, a random day or a new event, or **Delete**.

### Events and random days

- **Events** are named, dated groups. Open one to see a cover print, a masonry of photos, comments and neighbour arrows. **Edit event** changes name, dates, description, kind and circles, or deletes it (keeping or removing the photos).
- **Random days** are auto albums, one per calendar day. They appear on the Events page under their own heading.
- **Moving photos:** in the viewer press **Move**, or press **Select** on any grid and choose **Move to…**. An emptied random day disappears.
- **Changing a photo's date** moves it to the matching random day (events keep their photos).

### Timeline and All photos

- **Timeline** lists every event and day, newest first. Use the circle control to show only one circle's photos.
- **All photos** is the full river, grouped by year and month. Filter by year, by source (events, random days, lobby) or by circle.

### Photo viewer

Open any photo or video full screen. From here you can **Download** the original, **Copy** the picture (or the link for a video), open **Date & circles**, **Move**, edit the picture, heart it, and read or write comments. Videos play and seek in the browser. If a clip cannot play (for example some iPhone HEVC files) the viewer offers the download instead.

### Circles and people

A **circle** is a label you put on photos and events (for example "Family", "Goa 2024", or a person). **All** is always on and shows everything.

- Create, rename, recolour and give circles a picture from the **Circles** page or the circle manager in All photos and the Timeline.
- **Face grouping (optional):** on the Circles page press **Start scanning**. The browser finds faces, groups the same person, and asks **Who is this?**. Naming a group makes a circle with that face as its picture. You can also link a group to an existing circle, merge two groups, hide one, or remove a wrong face.
- New uploads are scanned when the site is quiet. A match appears under **Recent** as "Is this X?", and the circle is only added after you press **Yes**.
- Everything runs **in your browser** with `face-api.js`. The model files (about 12 MB) download once on first use. Only each face's position and a 128-number fingerprint are stored in your database; no pictures leave the site. Scanning is off until you start it. Face fingerprints are biometric data, so keep your database private.

### Favourites

Heart a photo or star an event or day. **Favourites** shows starred events and hearted photos together.

### Recently deleted (the bin)

Deleting never destroys anything at once. Items go to **Recently deleted** and are wiped for good after **30 days**. You can restore them or **Delete forever** earlier. Only when an item is finally wiped are its messages removed from the Telegram channel.

### Posting straight into the Telegram channel

You can use Telegram itself as an inbox:

1. Open your private storage channel in Telegram and post photos or videos (also images or videos sent as files).
2. Within about a minute they appear in the **Lobby**, with a preview and the date taken.
3. Press **Check Telegram** in the Lobby to pull them in immediately.

Notes:

- Messages posted while the server was asleep are caught up on the next start.
- A quiet channel costs one Telegram request per minute and no database query, so Neon can still sleep.
- Dates for these items come from the file's own info when sent as a file, then the file name, then the post time. Set `TELEGRAM_TZ` (default `Asia/Kolkata`) to change the clock used.
- Set `TELEGRAM_SYNC=off` to turn the watcher off, or `TELEGRAM_SYNC_HISTORY=skip` on the very first run to ignore what is already in the channel.

### Settings

- **Profile:** your name and a profile photo (drop or paste an image).
- **Storage:** photo and video counts and sizes, by year.
- **Recently deleted:** a link to the bin.
- Passwords are **not** changed from the app. Edit `PRATIK_PASSWORD` on Render instead.

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| **Ctrl/Cmd + V** | Paste images into the upload window. |
| **Ctrl/Cmd + A** | Select everything on a selectable grid (Lobby, All photos, event). |
| **Shift + click** | Select a range of photos. |
| **Esc** | Close dialogs, leave selection mode, close the login box. |

---

## Environment variables

| Variable | Required | What it is |
| --- | --- | --- |
| `AUTH_SECRET` | yes | Signs the login cookie (`openssl rand -hex 32`). Needs 16+ characters; use 32+. |
| `PRATIK_PASSWORD` | yes | Your sign-in password. |
| `DATABASE_URL` | yes | Neon connection string. |
| `TELEGRAM_API_ID` | yes | From my.telegram.org. |
| `TELEGRAM_API_HASH` | yes | From my.telegram.org. |
| `TELEGRAM_SESSION` | yes | From `npm run session`. Keep secret. |
| `TELEGRAM_CHAT_ID` | yes | The private channel id, e.g. `-1001234567890`. |
| `RENDER_EXTERNAL_URL` | auto | Set by Render; used for the self-ping. |
| `TELEGRAM_SYNC` | no | `off` disables the channel watcher. |
| `TELEGRAM_SYNC_HISTORY` | no | `skip` on first run ignores what is already in the channel. |
| `TELEGRAM_TZ` | no | Time zone for channel-posted items. Default `Asia/Kolkata`. |
| `GUEST_UPLOAD` | no | `off` disables the secret login-page uploader. |

---

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Cannot sign in | `AUTH_SECRET` (16+ chars) and `PRATIK_PASSWORD` must both be set on Render. Remember: tap **N** three times, then type the password. |
| Library does not load | `DATABASE_URL` is wrong or the Neon project is paused. Check the Render logs. |
| Uploads fail with "Telegram storage is not set up" | One of `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `TELEGRAM_SESSION`, `TELEGRAM_CHAT_ID` is missing. |
| No `[telegram] connected` in the logs | The session string is wrong or expired. Run `npm run session` again and update the variable. |
| Channel posts do not appear | The logged-in account must be owner or admin of the channel, and `TELEGRAM_CHAT_ID` must be the `-100…` id. Press **Check Telegram** in the Lobby. |
| First page load is slow | Render's free plan was asleep. Add the [UptimeRobot](#keep-it-awake-uptimerobot) monitor. |
| A very large upload fails | The free Render disk is temporary and needs free space equal to the file while it is being sent. Try a smaller file. |
| A video will not play | The browser may not support the codec (some iPhone HEVC files). Use **Download**. |
| Faces are not found in a group shot | Scanning uses a small preview image, so very small faces are skipped. |

## Backups, privacy and limits

- **Back up what matters.** Telegram does not promise storage forever. Download anything precious (select photos, then **Zip**).
- **Private by design.** Every page and API route requires a valid session cookie, except `/login`, `/api/login`, `/api/ping`, upload-progress checks and the optional secret uploader.
- **Secrets stay in environment variables.** Never commit `.env.local`. If `TELEGRAM_SESSION` leaks, end that session in Telegram (Settings > Devices) and run `npm run session` again.
- **Limits:** 2 GB per file (4 GB only for Telegram Premium accounts); Render's free disk is temporary; Neon's free tier has storage and compute caps.

## Project layout

```
src/app/            Pages (home, timeline, events, albums/[id], photos, lobby, circles, favourites, settings, login) and API routes
src/app/api/        library, ops, media (upload, stream, progress), login, logout, ping, profile, theme, faces, zip, trash, sync, guest-upload, password
src/components/     UI building blocks (lightbox, upload dialog, editors, circle pickers, skeleton loaders)
src/core/           Client logic: store (in-memory library), auth/session, users, media upload, photo dates, face engine
src/server/         db.js (Neon + schema), library.js (queries and edits), telegram.js (MTProto), channelSync.js, trash.js, faces.js, zip.js
src/styles/         Design system in numbered CSS files (imported in order from layout.jsx; keep that order)
src/instrumentation.js  Starts Telegram, the channel watcher and the bin purge when the server boots
public/             Logo, page pattern, favicon, self-hosted fonts, face models
scripts/            generate-session.mjs (Telegram login)
tests/              Unit tests (face matching maths)
render.yaml         Render Blueprint
```

**Tech stack:** Next.js 14 (App Router), React 18, Neon Postgres (`pg`), Telegram MTProto (GramJS), `@vladmandic/face-api`, Node 20.

**Design:** a quiet archive: warm paper background, cream cards with hairline borders, Playfair Display for headings, Caveat for dates and notes, Figtree for body text, terracotta accent. Fonts are self-hosted, so there is no Google Fonts request.

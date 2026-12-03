# NOTICE FOR LOVABLE (and any other AI editor)

Read this before changing anything in this project.

## The rule: local mode exists ONLY when no env is attached

Nest has two modes, chosen automatically on the server (`src/core/mode.js`):

| Situation | Mode | What happens |
| --- | --- | --- |
| **None** of `AUTH_SECRET`, `PRATIK_PASSWORD`, `DATABASE_URL`, `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `TELEGRAM_SESSION`, `TELEGRAM_CHAT_ID` is set | **Local (frontend-only)** | No Neon, no Telegram. Everything runs in the browser: library in IndexedDB, photos/videos as blobs in IndexedDB, small settings in localStorage. |
| **Any** of those variables is set | **Server (normal)** | Original behaviour, untouched: Neon + Telegram + signed-cookie login. Local mode is completely off. |

Do **not** make local mode depend on anything else, and do **not** let it switch on when an env variable exists.

## Local mode facts

- Sign-in password: **`Nest#2026`**. The password box placeholder reads **`Enter Pass : Nest#2026`**. Tap the letter **N** three times on the login page to open the box.
- The lock is client-side only (a `nest_session=local-pratik` cookie). It is a convenience, not security.
- The browser-side backend lives in `src/core/local/` (`api.js` answers `/api/*` by wrapping `window.fetch`, `data.js` = library/ops/bin/people, `blobs.js` = files, `zip.js`, `backup.js`).
- The rest of the app is unchanged and does not know which mode it is in. Components only check `isLocalMode()` for URLs, Telegram-only UI and notices.
- User-facing notices: login-page hint, `LocalBanner` (all pages), `LocalInfoDialog`, and the Settings › Local mode card (storage use, backup, restore, erase).

- First run in local mode seeds ~540 generated sample photos (`src/core/local/seed.js`, `LocalSeeder.jsx`). Records are tagged `sample` so Settings can remove them. Never seed in server mode.

## Do not

- Do not add env variables, secrets or a database to "make it work". With none attached it already works.
- Do not remove `src/core/local/boot.js` (imported by `Shell.jsx`) or the `data-mode` attribute set in `src/app/layout.jsx`.
- Do not rewrite the app to Vite/Supabase. It is a Next.js 14 app and needs a Node host (`npm run dev` / `npm start`) because of `src/app/layout.jsx` and `src/middleware.js`.
- Do not store photos in localStorage (about 5 MB cap). Files stay in IndexedDB.

## Going online

Add the env variables from `.env.local.example` and redeploy. Local mode turns itself off. Data saved in local mode is not migrated: export a zip or backup first.

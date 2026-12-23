# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`bpad` is a personal, **end-to-end encrypted** note-capture app deployed as an **Azure Static Web App**: a React/Vite frontend (`frontend/`) served statically, backed by an Azure Functions Python API (`api/`). Azure SWA routes requests under `/api/*` to the Functions app automatically, so the two pieces are deployed together as one unit.

The server is a **zero-knowledge** store: note contents are encrypted in the browser and the API only ever sees ciphertext (`iv`/`ct`). Anything that would require the server to read note contents is off the table by design.

User-facing copy is **English**, delivered via the `t()` i18n layer (`frontend/src/i18n/`) — never hardcode user-facing strings in components. Code comments and logs are **English**; design docs under `docs/` are Czech. Adding a language means adding a sibling dictionary next to `i18n/en.ts`, then widening both the `Locale` union and the `LOCALES` record in **`i18n/translate.ts`** (the React-free core; `index.tsx` only holds the hook/provider). The language switcher is already built and stays hidden while only one locale is registered. One deliberate exception: `frontend/src/featuresData.ts` holds the in-app Features page copy as plain English strings — add feature copy there, not to `en.ts`. The landing page (`Landing.tsx`) has its own, shorter copy in `en.ts`.

## Commands

### Frontend (`cd frontend`)
- `npm run dev` — Vite dev server (expects the API at `http://localhost:7071`)
- `npm run build` — type-check (`tsc -b`) then production build to `frontend/dist`
- `npm run test` — vitest (unit tests live beside sources as `*.test.ts`). There is **no jsdom**: tests run in plain Node, so anything touching `document`, `localStorage` or `URL.createObjectURL` has to stub the global itself (see `api.test.ts` and `backupFile.test.ts`). That keeps the suite fast and dependency-free — prefer stubbing over adding a DOM environment.
- `npm run lint` — oxlint
- `npm run preview` — serve the production build locally

### API (`cd api`)
- `source .venv/bin/activate && func start` — run the Functions host locally on port **7071** (Azure Functions Core Tools). The frontend dev build hardcodes this URL. **The venv must be activated first**: `func` resolves its Python worker from `PATH`, so a bare `func start` picks up the system interpreter and dies with `ModuleNotFoundError: No module named 'pydantic'` followed by "No job functions found". Prefixing the command (`.venv/bin/python -m ...`) does not help — the worker is a separate process.
- `POW_DIFFICULTY=0 func start` disables registration proof-of-work, which makes it possible to register a test account with dummy values via `curl`.
- `python -m pytest` — test suite (`test_*.py` beside the sources)
- Dependencies: `pip install -r requirements-dev.txt` (runtime deps only: `requirements.txt`)
- Python 3.12. **Use the `.venv` in `api/`** — it has the dependencies installed. (A stray empty `api/venv/` also exists; both are gitignored, but `venv/` is not the one you want.)

There is no root-level build; each part builds independently and CI wires them together.

## Architecture

**Auth is custom and password-derived.** `api/auth.py` issues **JWT (HS256)** session tokens signed with `SESSION_SIGNING_KEY`; without it the API fails closed everywhere except a local dev host (`AZURE_FUNCTIONS_ENVIRONMENT == "Development"`, which falls back to a known insecure key). The client never sends the password: `frontend/src/crypto.ts` derives keys with **Argon2id** (`hash-wasm`) + HKDF + AES-256-GCM and sends only an auth verifier, which the server stores PBKDF2-hashed. Registration is throttled by stateless proof-of-work (`api/pow.py`, HMAC-signed challenge bound to a username, difficulty via `POW_DIFFICULTY`, `0` disables it for tests). Optional biometric unlock uses WebAuthn PRF (`frontend/src/biometric.ts`).

**Routes** (`api/function_app.py`, 17 of them): `auth/*` covers pow-challenge, register, salt, login, verify-email, send-verification, recovery-material, recover, delete-account, me, preferences; `notes` and `notes/{id}` cover CRUD; `feedback` takes a message. Request/response shapes are Pydantic models in `api/models.py`. `notes` accepts an optional client-supplied `created_at` on create — that is how a backup restore keeps original timestamps; everything else about a note's identity is server-assigned.

**Account deletion** (`api/account_ops.py`) runs in slices of about 20 s because a SWA request may take at most 45 s and managed functions have no background jobs: the client repeats `auth/delete-account` until `done`, and a login to a half-deleted account (`User.deleting`) continues the job and answers 410. **Any new container or blob that holds user data must be added to `account_ops.delete_account`** (feedback is deliberately kept, and the UI says so). Session tokens are stateless and outlive the account, so `_require_user` also checks that the account exists and is older than the token; a test that needs a session must create the user (`testing_helpers.sign_in`).

**Sign-up statistics:** an ad link carries `?src=<tag>`; `frontend/public/src.js` passes it from the static pages to the app, which keeps it in memory only and sends it with the registration (`User.source`). Everything else is derived from note timestamps by `api/signup_stats.py`, run by hand with a read-only connection string. No cookies, no third-party scripts, no visit tracking — keep it that way.

**Privacy policy:** `/privacy` is a static page in `frontend/scripts/generate-seo-pages.js`. It states exactly what is stored, for how long and which companies handle it, so **a new stored field, retention period or outside service must be added there in the same change**. Logs must not contain e-mail addresses or usernames.

**Storage is Azure Cosmos DB** via `api/repository.py`, which is the pattern to follow for any new persisted type: a `Protocol` interface + an `InMemory*` implementation (fallback when `COSMOS_CONNECTION_STRING` is unset; used by tests) + a `Cosmos*` implementation + a `get_*_repository()` factory. Containers: `notes` (partition `/user_id`), `users` (`/username`), `email_index` (`/id`, enforces email uniqueness via atomic create), `feedback` (`/user_id`, write-only from the app — read it in the portal's Data Explorer). The Cosmos account is **serverless**, so extra containers cost nothing fixed — don't cram new document types into an existing container to save money.

**Images in notes** are stored in Azure Blob Storage (private container `note-images`), one blob per picture, with metadata in the Cosmos container `images` (partition `/user_id`). The client downscales to 1600 px WebP, **seals the bytes with the user's data key** (`sealBytes`, IV in the first 12 bytes) and PUTs the ciphertext straight to a short-lived SAS URL, so the server sees `application/octet-stream` and never the picture — the same zero-knowledge property notes have. Markdown carries a stable `bpad-img:ID` reference, never a SAS URL; `images.ts:loadImage()` turns it into a `blob:` URL of the decrypted bytes, kept in the in-memory LRU in `imageCache.ts` (emptied by `clearSession()`, so a locked session shows no pictures). `imageCache.ts` deliberately imports nothing — `session.ts` empties it and `images.ts` imports `session.ts`. Because the server cannot read a note, the client reports the `image_ids` a note references on save and the API reconciles blob lifetime from that (`api/images_ops.py`). A note may reference at most `max_images_per_note` distinct images — a per-user quota on the Cosmos `users` document, default 10, deliberately **not** writable through any endpoint (change it by hand in Data Explorer). `auth/me` reports it as `maxImagesPerNote`, the editor blocks insertion once a draft hits it, and `notes` create/update answer 403 if the reported `image_ids` go over.

**Backups** (`frontend/src/backup.ts`) let the user export every note to a file and read it back on `/restore` without an account — the cover for losing both the password and the recovery code. The file is a ZIP (`format: bpad-backup`, `version: 2`) holding `backup.json`, an `images/` folder with the pictures the notes embed, and — in plain mode only — a human-readable `notes/*.md` export. `backup.json` is either `{ …header, encrypted: false, notes: [...], images: [...] }` or the same header with `encrypted: true` plus `kdf`, `iv` and `ct`, where the ciphertext is AES-256-GCM over the JSON `{ notes, images }` and each `images/<id>.bin` is sealed with the same key (IV in the first 12 bytes). Version 1 `.json`/`.bpad` files still open. The key is Argon2id over the backup passphrase used **directly** — no HKDF, unlike the login path — derived once per archive, and the KDF parameters travel in the file so raising them never orphans an old backup. `backup.ts`, `backupArchive.ts`, `backupZip.ts`, `backupMarkdown.ts` and `imageRefs.ts` stay pure (no UI, no network); `backupFile.ts` does the download/read, `backupExport.ts` the export orchestration, `backupImport.ts` the restore. Import is deliberately best-effort and idempotent: images are uploaded first and the notes' `bpad-img:` references rewritten to the new ids, notes are deduplicated on `created_at` + content with image ids normalised away, sent one at a time, and a single failure does not abort the rest. Hitting the image upload rate limit stops the whole import so a re-run can finish it. Format described in `docs/superpowers/specs/2026-07-31-export-import-s-obrazky-design.md`.

**Email** goes through Azure Communication Services (`api/mailer.py`, resource `bpad-comms`). Note it is deliberately **best-effort**: send failures are caught and logged, never raised. That is right for verification mail (the account exists regardless) but means email must never be the only record of something you cannot afford to lose.

**Rate limiting** (`api/ratelimit.py`) is an in-memory sliding window — per-instance and therefore only approximate on serverless. It is a brake against runaway clients, not a defence against a determined attacker; a hard limit belongs at the infra layer.

**Frontend** is routed with react-router (`App.tsx`): unauthenticated visitors get `Landing`/`AuthGate`, an idle-locked session gets `LockScreen`, authenticated users get `Home`, `NoteDetail`, `Account`, `Features`. The catch-all route is `Capture`, which turns a URL pasted into the address bar (`dev.bpad.pro/https://example.com`) into a new note and redirects to it. Two paths are handled by **early returns above the auth check** — `/verify` (the link from the e-mail) and `/restore` (opening a backup) — because both must work for someone who cannot log in, and because the catch-all `Capture` would otherwise swallow them. Any future route with that property belongs there too, not in `<Routes>`. `api.ts` and `authApi.ts` talk to the API; both switch base URL on `import.meta.env.DEV` (`http://localhost:7071/api/...` vs relative `/api/...`). Notes are cached for offline read in `offlineCache.ts`. **Anything stored per user in the browser must go through `storageFor(username)` in `publicComputer.ts`, never `localStorage` directly**: when the user ticks “This isn't my computer” at login, it keeps the data in the tab's memory instead. A new key also has to be added to `ownsKey()` there. The one exception is `guestNote.ts`: text written on the landing page before there is an account lives in the tab (`sessionStorage`, only to survive a reload) and must never reach `localStorage` or the server.

**SWA gotcha:** Static Web Apps does **not** forward the `Authorization` header to managed functions, so the session token is sent in a custom **`X-Auth-Token`** header (`Authorization: Bearer` remains a fallback for direct API calls). The API also sets `Access-Control-Allow-Origin` (`ALLOWED_ORIGIN`, `*` in dev) on every response.

**PWA:** `vite-plugin-pwa` generates the manifest and service worker from `frontend/vite.config.ts` (`registerType: 'prompt'` — the update is user-confirmed via `UpdatePrompt.tsx`, not silent). Icons are generated from `frontend/scripts/icon-master.png` by `scripts/generate-icons.py`; `scripts/check-icons.py` validates the built manifest after `npm run build`. The illustration inside the welcome note comes from `frontend/scripts/generate-welcome-image.py` (Pillow, no SVG toolchain needed) — edit that script and re-run it rather than the `.webp` it writes. It is deliberately **not** in the service worker's `globPatterns`: it is fetched once during registration, when the user is online anyway, so precaching it would cost every user 30 KB for a file they need once. Note `any` and `maskable` icons are **separate files on purpose** — Android crops maskable icons to a launcher shape and only the centred 80%-diameter circle survives, so one file cannot serve both roles.

**Deployment:** two environments, each its own Static Web App fed by its own workflow under `.github/workflows/`, both via `Azure/static-web-apps-deploy` (build config `app_location: /frontend`, `api_location: api`, `output_location: dist`). `azure-static-web-apps-dev.yml` deploys the **dev** branch to `dev.bpad.pro` (existing SWA `bpad`/green-bay); `azure-static-web-apps-prod.yml` deploys **master** to `bpad.pro` (SWA `bpad-prod`, secret `AZURE_STATIC_WEB_APPS_API_TOKEN_PROD`). Both SWAs share one Cosmos account but select different databases via `COSMOS_DATABASE` (dev → default `bpad`, prod → `bpad-prod`). Day-to-day: feature branch → PR to `dev` → merge deploys dev; promote by merging `dev` → `master`. See `docs/superpowers/specs/2026-07-21-dev-prod-prostredi-design.md`.

## Environment variables

| Variable | Purpose |
|---|---|
| `SESSION_SIGNING_KEY` | Signs session tokens. **Required** — API fails closed in production without it. |
| `COSMOS_CONNECTION_STRING` | Cosmos DB. Unset → in-memory repositories (data lost on restart). |
| `COSMOS_DATABASE` | Cosmos database name (default `bpad`). Lets dev/prod share one account with separate databases (`bpad` vs `bpad-prod`). |
| `ACS_CONNECTION_STRING`, `EMAIL_SENDER` | Azure Communication Services email. Unset → the link is only logged. |
| `APP_BASE_URL` | Base for links in emails (default `http://localhost:5173`). |
| `POW_DIFFICULTY` | Registration proof-of-work leading zero bits (default `20`, `0` disables). |
| `FEEDBACK_EMAIL` | Recipient of feedback notifications. Unset → the message is only logged (it is still stored). |
| `ALLOWED_ORIGIN` | CORS origin (default `*`). |

## Notes

- **Design docs live in `docs/superpowers/specs/`** (and plans in `docs/superpowers/plans/`), written in Czech. Read the relevant spec before changing a feature it covers.
- The root `index.html` is a leftover deployment-pipeline smoke-test page, **not** the app. The real app entry is `frontend/index.html` → `frontend/src/main.tsx`.

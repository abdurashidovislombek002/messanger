# PROGRESS.md

Status after the hardening, testing, and end-to-end pass.

- **Last updated:** 2026-12-01
- **Session rule:** read `AGENTS.md` and this file at the start of every session; update this file at the end of every task.

## Verification snapshot

| Part     | Command                 | Result |
| -------- | ----------------------- | ------ |
| backend  | `npm run build`         | Passes |
| backend  | `npm test`              | Passes: 6 files, 30 tests (temp PostgreSQL, no external DB needed) |
| backend  | `npm test` x5           | Passes 5 consecutive runs |
| backend  | `npm run lint`          | Passes |
| backend  | `npm run format:check`  | Passes |
| frontend | `npm run typecheck`     | Passes |
| frontend | `npm run build`         | Passes |
| frontend | `npm run lint`          | Passes |
| frontend | `npm run format:check`  | Passes |
| frontend | `npm test`              | Passes: 3 files, 17 tests |
| landing  | `npm run check`         | Passes: 0 errors, 0 warnings, 1 hint |
| landing  | `npm run build`         | Passes |
| landing  | `npm run lint`          | Passes |
| landing  | `npm run format:check`  | Passes |
| e2e      | `npm test` (in `e2e/`)  | Passes: 1 Chromium test (register two users, realtime messages, read receipt) |
| landing  | Lighthouse (production build) | Performance 92, Accessibility 100, Best Practices 100, SEO 100 |

## DONE

### Backend

- [x] Fastify 5 app with helmet, CORS, global rate limiting, auth, multipart, structured errors, and Socket.IO on the same HTTP server.
- [x] Zod-validated environment config; `.env.example` documents every variable.
- [x] Prisma schema: `User`, `Conversation`, `Message`, `MediaFile`, `CallLog`, `RefreshToken`; enums for message/media/call state, including `MessageType.CALL`.
- [x] Auth: argon2 hashing, JWT access (15m) + refresh (30d), hashed rotating refresh tokens with reuse detection (token family revoked), logout revocation.
- [x] Users: `GET /api/users/me` and `GET /api/users/search`.
- [x] Conversations: list with last message/unread count, canonical user-pair create/upsert, paginated messages, mark-as-read.
- [x] Messages: text (sanitized, idempotent `clientId`) and multipart voice/video-note uploads with mime, size, duration, and waveform validation. Over-limit or invalid durations are rejected; waveform clamped to `0..1`.
- [x] Media: local disk storage behind a `Storage` interface, HMAC-signed URLs with expiry, HTTP Range support, byte caps; `GET /api/media/:id/url` requires conversation participation.
- [x] Upload streaming saves during iteration (no parser hang) and cleans up partial files on error/duplicate.
- [x] Calls: Socket.IO auth, presence map, typing events, invite/accept/decline/end, ICE/offer/answer forwarding, 30s ring timeout, busy/offline/declined/missed handling, disconnect cleanup, call-log persistence and `GET /api/calls/logs`.
- [x] `call:invite` requires the caller and callee to share a conversation; call lifecycle requires an answer on accept; connected calls append a `CALL` entry to chat history.
- [x] Delivered receipts: `emitMessageNew` marks `SENT` as `DELIVERED` when the recipient is online, emits `message:new` + `message:status`, and pending messages are marked delivered on reconnect.
- [x] Socket handler registration happens before async DB setup, so early client events are not dropped.
- [x] Maintenance job cleans orphaned media files and expired/revoked refresh tokens; graceful shutdown on SIGINT/SIGTERM.
- [x] Health (`GET /health`) and client config (`GET /api/config`).
- [x] Vitest integration suite (auth, messaging, media, realtime, calls) with a temp-PostgreSQL runner; ESLint + Prettier.

### Frontend

- [x] React app with auth gate, session persistence, automatic token refresh, and Socket.IO lifecycle tied to auth.
- [x] Login/register UI with client-side validation and dark/light theme toggle.
- [x] Sidebar with conversation list, unread badges, presence, typing indicators, user search, and new-conversation flow.
- [x] Message list with infinite scroll/load-earlier, day separators, scroll handling, optimistic text send, sent/read ticks, and `CALL` system rows.
- [x] Voice messages: hold-to-record, tap-to-lock, slide-to-cancel, waveform capture, limits, playback with seek and speed.
- [x] Round video notes: camera preview, camera flip, timer, limits, circular play/mute UI.
- [x] Realtime updates for new messages, status, presence, typing; auto mark-read while active; reconnect banner and query resync.
- [x] Signed media URL refresh on media error via `useMediaSource` (retries up to 2 times).
- [x] 1-to-1 video calls: outgoing/incoming screens, accept/decline, mic/camera toggles, camera flip, minimize, end call, ringtone, ICE restart on network change; call button disabled while a call is active.
- [x] Mobile-first responsive layout and dark/light theme.
- [x] Vitest component/store tests; ESLint + Prettier.

### Landing

- [x] Astro + Tailwind static landing page with Navbar, Hero, Features, How It Works, Security, FAQ, CTA, Footer, device mockup.
- [x] Theme toggle, SEO/OpenGraph/Twitter meta, canonical URL, env-driven CTA links.
- [x] Production build passes; type-check passes; ESLint + Prettier configured.

### Tooling / delivery

- [x] Root `.gitignore` covering deps, builds, env files, generated Astro output, uploaded media, and test/browser artifacts.
- [x] Playwright E2E harness: `e2e/run-e2e.mjs` boots a temp PostgreSQL on port 55434, migrates, builds/starts the backend, starts the frontend on `127.0.0.1:5173`, runs Playwright, and tears everything down.
- [x] Root `README.md` with setup, decisions/assumptions, known limitations, and manual QA checklist.
- [x] Docker assets (backend/frontend/landing Dockerfiles, nginx configs, root `docker-compose.yml`) authored for a full-stack `docker compose up`.

## IN PROGRESS

- None. The functional work and automated verification are complete.

## NOT STARTED

- Full manual QA on real hardware (microphone/camera, Safari iOS, cross-device/cross-network calls, TURN-relayed call) - see `README.md` checklist.
- CI pipeline file (GitHub Actions) running all builds, type-checks, lint, backend tests, and E2E.
- Production media storage (S3/MinIO) behind the existing `Storage` interface; retention policy beyond orphan cleanup.
- Profile editing / avatar upload; account deletion; block/report.
- Push, desktop, or email notifications.
- In-chat message search.
- Read-only call history view (`GET /api/calls/logs` exists; calls currently surface as `CALL` rows in chat).
- Reverse proxy with HTTPS/WSS and production secrets management.

## KNOWN BUGS / LIMITATIONS

1. **Docker not executable in this environment.** Docker CLI is not installed here, so `docker compose up`, the Dockerfiles, and nginx configs are authored but unverified locally. Verify on a machine with Docker: `docker compose up --build` from `messenger/`.
2. **Lighthouse flags gotcha.** Current Chrome versions can show a "prevented page load with an interstitial" error if headless Lighthouse is given `--no-sandbox`/`--disable-gpu`; use the minimal `--headless=new` flags in `README.md`. Latest measured scores: 92/100/100/100.
3. **TURN needs a public IP.** Compose defaults `TURN_EXTERNAL_IP=127.0.0.1`; set it to the host's public IP (and open 3478/5349) for calls across networks. `TURN_URL` must be reachable by browsers.
4. **Single-instance realtime.** Presence, typing, and call state are in-memory; running multiple backend replicas requires a Socket.IO adapter (e.g. Redis) and shared state.
5. **Local disk media.** Default storage is local disk; media is lost unless the volume is persisted, and it does not scale horizontally without S3/MinIO.
6. **Tokens in `localStorage`.** Access/refresh tokens are stored client-side; a strict Content-Security-Policy and short token lifetimes mitigate XSS risk.
7. **No HTTPS/WSS locally.** `getUserMedia` requires `localhost` or HTTPS; production needs TLS termination (the app assumes a secure origin).

**Setup note:** no `.env` files are committed. Copy each `.env.example` to `.env` and set real secrets before running the backend outside Compose.

## NEXT STEPS

1. Run `docker compose up --build` on a Docker-enabled machine and verify health, text, media, and calls.
2. Run Lighthouse against the landing production build; fix any regressions.
3. Execute the manual QA checklist in `README.md` (mic, camera, Safari iOS, cross-network, TURN-relayed call).
4. Add CI (GitHub Actions) for lint, format check, builds, backend tests, frontend tests, and Playwright E2E.
5. Add a Socket.IO Redis adapter and S3/MinIO storage before scaling horizontally.

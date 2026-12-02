# Messenger

A fast, private **1-to-1** messenger: text chat, voice messages, round video notes, photo/video/file attachments, and 1-to-1 video calls (WebRTC signaling only).

The project is three independently runnable parts:

```
messenger/
  backend/    # Fastify API, Socket.IO signaling, Prisma/PostgreSQL, media storage
  frontend/   # React chat app
  landing/    # Astro marketing page
  e2e/        # Playwright end-to-end tests + runner
```

## Features

- **Text chat** - optimistic send, typing indicators, presence, unread counts, read receipts, delivered state.
- **Voice messages** - hold/tap-to-record in the browser, waveform capture, upload, playback with seek and speed.
- **Round video notes** - in-browser recording, camera flip, circular playback.
- **Attachments** - up to 10 photos, video clips, or generic files per message, with a caption, thumbnail grid/lightbox, per-file upload progress, cancel, and retry.
- **1-to-1 video calls** - incoming/outgoing UI, accept/decline, mic/camera toggles, camera flip, minimize, end call, ICE restart on network change. Calls appear as system rows in chat.
- **Accounts** - register/login, JWT access + rotating refresh tokens, user search.
- **Media** - HMAC-signed, expiring absolute media URLs; range requests; the client refreshes URLs on playback error.

Out of scope by design: group chats, channels, audio-only/conference calls, stickers, stories, bots, and push/email/SMS notifications.

## Requirements

- Node.js 20+ and npm 10+
- PostgreSQL 16 (or Docker)
- A modern browser; `getUserMedia` requires `localhost` or HTTPS
- Optional: Docker Desktop (PostgreSQL, coturn, full-stack Compose)
- Optional: S3-compatible bucket for production media; local disk is the development default
- Optional: `ffmpeg`/`ffprobe` on the backend for video duration/poster generation (graceful fallback without it)

## Quick start (local development)

Each part has its own dependencies and config.

### 1. Backend

```powershell
cd backend
Copy-Item .env.example .env    # replace every placeholder secret
# start PostgreSQL + coturn (or use an existing PostgreSQL):
docker compose up -d
npm install
npx prisma migrate deploy
npm run dev                    # http://localhost:3000
```

`PUBLIC_BASE_URL` must match the browser-visible backend origin. Media URLs are absolute and signed; `MEDIA_URL_TTL_SECONDS` defaults to 24 hours. Keep `STORAGE_DRIVER=local` for local development, or configure the S3 variables.

### 2. Frontend

```powershell
cd frontend
Copy-Item .env.example .env    # VITE_API_URL defaults to http://localhost:3000
npm install
npm run dev                    # http://localhost:5173
```

### 3. Landing

```powershell
cd landing
Copy-Item .env.example .env
npm install
npm run dev                    # http://localhost:4321
```

## Docker (full stack)

A root `docker-compose.yml` builds and runs PostgreSQL, coturn, the backend, the frontend (nginx), and the landing page (nginx). The compose defaults are development-only secrets; override them for anything public.

```powershell
# from messenger/
docker compose up --build
# backend  http://localhost:3000
# frontend http://localhost:5173
# landing  http://localhost:4321
```

Set `TURN_EXTERNAL_IP` to the host's public IP for calls across networks, and set real `JWT_*` / `MEDIA_SIGNING_SECRET` / PostgreSQL credentials for deployments. Compose uses local disk media; production should use S3-compatible storage (see `DEPLOY.md`).

> Docker was not available in the environment where this project was finished, so the Compose stack and Dockerfiles are authored but not executed there. Verify them on a Docker-enabled machine.

## Testing and verification

| Part     | Commands                                                                 | Current result |
| -------- | ------------------------------------------------------------------------ | -------------- |
| backend  | `npm run build`, `npm test`, `npm run lint`, `npm run format:check`      | 7 files / 35 tests pass |
| frontend | `npm run typecheck`, `npm run build`, `npm test`, `npm run lint`, `npm run format:check` | 3 files / 19 tests pass |
| landing  | `npm run check`, `npm run build`, `npm run lint`, `npm run format:check` | Passing |
| e2e      | `cd e2e; npm install; npm test`                                          | Chromium smoke test |

- Backend tests spin up a temporary PostgreSQL instance (no external DB needed); set `E2E_DATABASE_URL` / `PG_BIN` to override.
- E2E: `e2e/run-e2e.mjs` builds the backend, boots a temp database, starts both servers on `127.0.0.1`, runs Playwright (system Chrome channel by default), and tears everything down.
- Attachment coverage includes image thumbnails/dimensions, message type inference, dangerous files, MIME mismatches, non-participants, stolen/already-attached media, and idempotent retries.

Lighthouse (landing production build, mobile defaults) previously scored **Performance 92 / Accessibility 100 / Best Practices 100 / SEO 100**. Re-run with:

```powershell
cd landing; npm run build; npm run preview
npx lighthouse http://127.0.0.1:4321 --chrome-flags="--headless=new" --view
```

> On recent Chrome versions, adding `--no-sandbox`/`--disable-gpu` for headless Lighthouse can trigger a "Chrome prevented page load with an interstitial" error. Use the minimal `--headless=new` flags shown above.

## Deployment

See `DEPLOY.md` for Render configuration, required environment variables, S3/R2 setup, the production playback root cause, and desktop/iPhone Safari QA.

## Decisions and assumptions

- **Voice/video note length** defaults to a 60-second cap (`MAX_VOICE_SECONDS` / `MAX_VIDEO_NOTE_SECONDS`); longer or invalid durations are rejected.
- **Attachments** are uploaded one file at a time to `POST /api/uploads`, then linked to a message with `POST /api/messages/attachments`. Limits default to images 10 MB, videos 100 MB, generic files 25 MB, and 10 attachments per message.
- **Message type inference** is `IMAGE` for all images, `VIDEO` for all videos, otherwise `FILE`; mixed batches use `FILE` with per-attachment kinds.
- **Calls are signaling-only** - the backend does not relay media. STUN is configured by default; TURN is required for restrictive networks.
- **Media URLs expire** (24-hour HMAC signatures by default) and include a separate thumbnail signature. The client transparently requests a fresh URL when playback fails.
- **Storage** is local disk by default and S3/R2/Backblaze-compatible when `STORAGE_DRIVER=s3`.
- **Ports** default to backend `3000`, frontend `5173`, landing `4321`, PostgreSQL `5432`, TURN `3478`/`5349`.
- **Realtime state is in-memory** (presence, typing, calls), suitable for a single backend instance.

## Known limitations

- No horizontal scaling yet: realtime state is per-process. Add a Socket.IO Redis adapter before running multiple backend replicas.
- Local disk media must be persisted as a volume; production should use S3-compatible storage. Orphan cleanup covers abandoned uploads and stale media, but there is no user-facing retention control.
- Video poster/duration extraction needs `ffmpeg`/`ffprobe`; without them videos still upload and play but may lack generated metadata.
- Access/refresh tokens are stored in `localStorage`; use a strict CSP and TLS in production.
- No HTTPS/WSS locally; production requires TLS termination at a reverse proxy.
- No push/email/SMS notifications, profile editing/avatars, account deletion, blocking, in-chat search, or standalone call-history screen (calls show as chat rows).
- Docker verification is pending on this machine (no Docker CLI available); S3/R2 was not exercised against live credentials here.

## Manual QA checklist

These require real hardware/accounts and were not automated:

- [ ] Microphone permission and voice recording/playback in Chrome and Safari iOS.
- [ ] Camera permission, round video recording, flip camera, and playback in Chrome and Safari iOS.
- [ ] Two real devices on different networks place a video call (verifies STUN/TURN and `TURN_EXTERNAL_IP`).
- [ ] Call with TURN forced (`iceTransportPolicy: "relay"`) to confirm media relays through coturn.
- [ ] Incoming call while offline/busy/declined/unanswered follows the expected state and logs a `CALL` row.
- [ ] Send/receive text, voice, video notes, images, video attachments, and files; verify delivered/read ticks and unread badges.
- [ ] Reconnect (toggle network) resyncs conversations/messages and shows/hides the connection banner.
- [ ] Media playback still works after the signed URL expires (client refreshes the URL).
- [ ] Upload cancel/retry, mixed batches, oversized files, and dangerous-extension rejection.

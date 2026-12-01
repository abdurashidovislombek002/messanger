# Messenger

A fast, private **1-to-1** messenger: text chat, voice messages, round video notes, and 1-to-1 video calls (WebRTC signaling only).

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
- **1-to-1 video calls** - incoming/outgoing UI, accept/decline, mic/camera toggles, camera flip, minimize, end call, ICE restart on network change. Calls appear as system rows in chat.
- **Accounts** - register/login, JWT access + rotating refresh tokens, user search.
- **Media** - HMAC-signed, expiring media URLs; the client refreshes URLs on playback error.

Out of scope by design: group chats, channels, audio-only/conference calls, arbitrary file sharing, stickers, stories, bots, push/email/SMS notifications.

## Requirements

- Node.js 20+ and npm 10+
- PostgreSQL 16 (or Docker)
- A modern browser; `getUserMedia` requires `localhost` or HTTPS
- Optional: Docker Desktop (PostgreSQL, coturn, full-stack Compose)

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

Set `TURN_EXTERNAL_IP` to the host's public IP for calls across networks, and set real `JWT_*` / `MEDIA_SIGNING_SECRET` / PostgreSQL credentials for deployments.

> Docker was not available in the environment where this project was finished, so the Compose stack and Dockerfiles are authored but not executed there. Verify them on a Docker-enabled machine.

## Testing and verification

| Part     | Commands                                                                 |
| -------- | ------------------------------------------------------------------------ |
| backend  | `npm run build`, `npm test`, `npm run lint`, `npm run format:check`      |
| frontend | `npm run typecheck`, `npm run build`, `npm test`, `npm run lint`, `npm run format:check` |
| landing  | `npm run check`, `npm run build`, `npm run lint`, `npm run format:check` |
| e2e      | `cd e2e; npm install; npm test`                                          |

- Backend tests spin up a temporary PostgreSQL instance (no external DB needed); set `E2E_DATABASE_URL` / `PG_BIN` to override.
- Backend suite: 6 files / 30 tests; confirmed passing 5 consecutive runs.
- Frontend suite: 3 files / 17 tests.
- E2E: `e2e/run-e2e.mjs` builds the backend, boots a temp database, starts both servers on `127.0.0.1`, runs Playwright (system Chrome channel by default), and tears everything down. It registers two users, exchanges realtime messages, and asserts the read receipt.

Lighthouse (landing production build, mobile defaults) scored **Performance 92 / Accessibility 100 / Best Practices 100 / SEO 100** - all above the >= 90 target. Re-run with:

```powershell
cd landing; npm run build; npm run preview
npx lighthouse http://127.0.0.1:4321 --chrome-flags="--headless=new" --view
```

> On recent Chrome versions, adding `--no-sandbox`/`--disable-gpu` for headless Lighthouse can trigger a "Chrome prevented page load with an interstitial" error. Use the minimal `--headless=new` flags shown above.

## Decisions and assumptions

- **Voice/video note length** defaults to a 60-second cap (`MAX_VOICE_SECONDS` / `MAX_VIDEO_NOTE_SECONDS`); longer or invalid durations are rejected.
- **Calls are signaling-only** - the backend does not relay media. STUN is configured by default; TURN is required for restrictive networks.
- **Media URLs expire** (15-minute HMAC signatures). The client transparently requests a fresh URL when playback fails.
- **Ports** default to backend `3000`, frontend `5173`, landing `4321`, PostgreSQL `5432`, TURN `3478`/`5349`.
- **Realtime state is in-memory** (presence, typing, calls), suitable for a single backend instance.

## Known limitations

- No horizontal scaling yet: realtime state is per-process and media is local disk. Add a Socket.IO Redis adapter and S3/MinIO storage first.
- Local disk media must be persisted as a volume; there is no built-in retention policy beyond orphan cleanup.
- Access/refresh tokens are stored in `localStorage`; use a strict CSP and TLS in production.
- No HTTPS/WSS locally; production requires TLS termination at a reverse proxy.
- No push/email/SMS notifications, profile editing/avatars, account deletion, blocking, in-chat search, or standalone call-history screen (calls show as chat rows).
- Docker verification is pending on this machine (no Docker CLI available); Lighthouse was measured locally (scores above).

## Manual QA checklist

These require real hardware/accounts and were not automated:

- [ ] Microphone permission and voice recording/playback in Chrome and Safari iOS.
- [ ] Camera permission, round video recording, flip camera, and playback in Chrome and Safari iOS.
- [ ] Two real devices on different networks place a video call (verifies STUN/TURN and `TURN_EXTERNAL_IP`).
- [ ] Call with TURN forced (`iceTransportPolicy: "relay"`) to confirm media relays through coturn.
- [ ] Incoming call while offline/busy/declined/unanswered follows the expected state and logs a `CALL` row.
- [ ] Send/receive text, voice, and video notes; verify delivered/read ticks and unread badges.
- [ ] Reconnect (toggle network) resyncs conversations/messages and shows/hides the connection banner.
- [ ] Media playback still works after the signed URL expires (client refreshes the URL).

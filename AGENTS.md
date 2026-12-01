# AGENTS.md

Project rules for every future session. **Read `AGENTS.md` and `PROGRESS.md` at the start of every session, and update `PROGRESS.md` at the end of every task.**

## Project goal

Messenger is a fast, private **1-to-1** messaging app with four core features:

1. Text chat
2. Voice messages
3. Round video messages (video notes)
4. 1-to-1 video calls (WebRTC, signaling only)

It is split into three independently runnable parts: a backend API/signaling server, a chat web app, and a marketing landing page.

## Allowed features

- 1-to-1 text chat, including typing indicators, presence, unread counts, and read receipts.
- Voice messages: record in browser, upload, store, and play back with waveform.
- Round video messages: record in browser, upload, store, and play back as circular notes.
- 1-to-1 video calls: WebRTC signaling, incoming/outgoing UI, mic/camera toggles, camera flip, minimize, end call.
- Supporting essentials: registration/login, JWT sessions, user search, conversation list, signed media URLs, call logs.

## Out of scope (do not add without explicit approval)

- Group chats, channels, broadcasts, or conversations with more than two participants.
- Audio-only calls, conference calls, or calls with more than two participants.
- Arbitrary file/document/image sharing beyond voice and round video notes.
- Bots, integrations, public feeds, or social features.
- Message editing, threads, reactions, or message deletion unless explicitly requested.
- Push notifications, email notifications, or SMS.

## Strict folder structure

```
messenger/
  AGENTS.md
  PROGRESS.md
  backend/    # ONLY backend code (API, signaling, DB, media, tests)
  frontend/   # ONLY the chat UI (React web app)
  landing/    # ONLY the landing / marketing page
```

Rules:

- `backend/` contains only server-side code. No React, Astro, Tailwind UI, or frontend components.
- `frontend/` contains only the chat UI. No server routes, database code, Prisma, or backend services.
- `landing/` contains only the landing page. It must stay independent from `frontend/` and shares no source code.
- Never create cross-imports between `backend/`, `frontend/`, and `landing/`.
- Do not move code between parts. Each part owns its own `package.json`, dependencies, config, and build.
- Keep generated artifacts (`node_modules/`, `dist/`, `.astro/`, `*.tsbuildinfo`, uploaded `media/`) out of source changes.
- Add dependencies only to the package that uses them.

## Tech stack

### Backend (`backend/`)

- Node.js 20+, TypeScript (strict, `NodeNext`)
- Fastify 5, `@fastify/cors`, `@fastify/helmet`, `@fastify/multipart`, `@fastify/rate-limit`
- Prisma 6 + PostgreSQL 16
- Socket.IO 4 for realtime messaging, presence, typing, and call signaling
- Zod for validation, JWT (`jsonwebtoken`) access/refresh tokens, `@node-rs/argon2` for passwords
- Vitest for tests
- Local disk media storage behind a swappable `Storage` interface
- Docker Compose with PostgreSQL and coturn (STUN/TURN)

### Frontend (`frontend/`)

- React 18 + Vite 6 + TypeScript (strict)
- Tailwind CSS 3
- TanStack React Query 5 for server state
- Zustand 5 for auth/call/UI stores
- `socket.io-client` for realtime
- `lucide-react` icons
- Browser APIs: WebRTC (`RTCPeerConnection`), `MediaRecorder`, `getUserMedia`, Web Audio

### Landing (`landing/`)

- Astro 5 + Tailwind CSS 3 + TypeScript (`astro/tsconfigs/strict`)
- Static output; env-driven links via `PUBLIC_APP_URL` and `SITE_URL`

## Coding rules

- **Typed:** TypeScript everywhere. Respect strict mode. Do not introduce `any`; reuse DTO/type definitions (`backend/src/modules/messages/types.ts`, `frontend/src/types/api.ts`).
- **Small files:** Keep files focused on one responsibility. Prefer splitting components, hooks, and services before they grow past roughly 200 lines.
- **Follow existing patterns:** Fastify route modules + service modules + Zod schemas on the backend; React hooks + React Query + Zustand on the frontend; Astro components/sections on the landing page.
- **Validate input:** Validate all external input with Zod on the backend and at form boundaries on the frontend.
- **Security:** Never hardcode, log, or commit secrets. Use `.env.example` as the template. Never expose internal errors or file paths. Verify conversation participation on conversation-scoped routes.
- **Errors:** Backend JSON errors use `{ error: { code, message, details? } }`.
- **Cleanup:** Always stop media tracks, clear timers, close peer connections, and revoke subscriptions on error and unmount.
- **Comments:** Only add comments that explain non-obvious reasoning. Do not add decorative comments. Do not add emojis.
- **Scope:** Change only the folder relevant to the task.

### Verification after every change

Run the relevant build and type-check before finishing:

- `backend/`: `npm run build` (type-check + emit). Run `npm test` when behavior changes.
- `frontend/`: `npm run typecheck` and/or `npm run build`.
- `landing/`: `npm run check` and `npm run build`.

Never leave a part failing its build/type-check. If a failure is pre-existing and unrelated, record it in `PROGRESS.md` instead of silently ignoring it.

## How to run each part

Prerequisites: Node.js 20+, npm 10+, Docker Desktop (for PostgreSQL and coturn), and a modern browser. `getUserMedia` requires `localhost` or HTTPS. Allow microphone and camera permissions.

### Backend

```powershell
cd backend
Copy-Item .env.example .env   # then replace every secret with a long random value
docker compose up -d          # PostgreSQL + coturn
npm install
npx prisma migrate dev --name init
npm run dev                   # http://localhost:3000
```

Other scripts: `npm run build`, `npm start`, `npm test`, `npm run test:watch`, `npm run prisma:generate`, `npm run prisma:migrate`.

### Frontend

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

Scripts: `npm run build`, `npm run preview`, `npm run typecheck`. Default API origin is `http://localhost:3000` (`VITE_API_URL`).

### Landing

```powershell
cd landing
Copy-Item .env.example .env
npm install
npm run dev                   # http://localhost:4321
```

Scripts: `npm run build`, `npm run preview`, `npm run check`. Uses `PUBLIC_APP_URL` (fallback `http://localhost:5173`) and `SITE_URL` (fallback `http://localhost:4321`).

### Default ports

| Service        | Port        |
| -------------- | ----------- |
| Backend API    | 3000        |
| Frontend       | 5173        |
| Landing        | 4321        |
| PostgreSQL     | 5432        |
| TURN/STUN      | 3478, 5349  |

## Session checklist

1. Read `AGENTS.md` and `PROGRESS.md`.
2. Check the request against allowed features and out-of-scope items.
3. Make the change only in the correct folder.
4. Run the relevant build and type-check; run tests when behavior changes.
5. Update `PROGRESS.md` (DONE, IN PROGRESS, NOT STARTED, KNOWN BUGS, NEXT STEPS).

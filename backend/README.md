# Messenger backend

Node.js + TypeScript backend built with Fastify, Prisma/PostgreSQL, Socket.IO, JWT + argon2, Zod, and local disk media storage behind a swappable interface. This package contains no frontend or landing code.

## Requirements

- Node.js 20+
- Docker + Docker Compose (for PostgreSQL and the TURN/STUN example)
- npm 10+

## Setup

```bash
cp .env.example .env
# edit .env: replace every placeholder secret with a long random value
docker compose up -d
npm install
npx prisma migrate dev --name init
npm run dev
```

The API listens on `PORT` (default `3000`). Socket.IO is mounted on the same HTTP server at `/socket.io`.

## Scripts

| Command                   | Purpose                                                  |
| ------------------------- | -------------------------------------------------------- |
| `npm run dev`             | Start with `tsx watch`                                   |
| `npm run build`           | Typecheck and emit JavaScript to `dist/`                 |
| `npm start`               | Run the built server                                     |
| `npm test`                | Run Vitest tests against a temporary PostgreSQL instance |
| `npm run test:ci`         | Same as `npm test` (non-watch CI entry point)            |
| `npm run test:watch`      | Run Vitest in watch mode                                 |
| `npm run lint`            | Run ESLint                                               |
| `npm run format`          | Format with Prettier                                     |
| `npm run format:check`    | Check formatting without writing                         |
| `npm run prisma:generate` | Regenerate the Prisma client                             |
| `npm run prisma:migrate`  | Create/apply a development migration                     |

`npm install` runs `prisma generate` via `postinstall`.

## Environment

Copy `.env.example` to `.env`. Secrets are required and have no defaults. Safe defaults exist for non-secret values (port, CORS origin, media limits, STUN/TURN URLs).

| Variable                                                     | Notes                                           |
| ------------------------------------------------------------ | ----------------------------------------------- |
| `PORT`                                                       | HTTP port, default `3000`                       |
| `DATABASE_URL`                                               | PostgreSQL connection string                    |
| `JWT_ACCESS_SECRET`                                          | Access-token signing secret                     |
| `JWT_REFRESH_SECRET`                                         | Refresh-token signing secret                    |
| `MEDIA_SIGNING_SECRET`                                       | HMAC secret for media URLs                      |
| `CORS_ORIGIN`                                                | Comma-separated allowed origins                 |
| `MEDIA_DIR`                                                  | Local upload root, default `./media`            |
| `MAX_VOICE_BYTES` / `MAX_VIDEO_NOTE_BYTES`                   | Upload byte caps                                |
| `MAX_VOICE_SECONDS` / `MAX_VIDEO_NOTE_SECONDS`               | Duration caps                                   |
| `STUN_URL`                                                   | Published by `GET /api/config`                  |
| `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`, `TURN_REALM` | TURN config; Compose uses these as placeholders |

`docker compose up -d` starts `postgres:16-alpine` and `coturn/coturn` with healthchecks, named volumes, PostgreSQL on `5432`, and TURN on `3478`/`5349`. Set `TURN_EXTERNAL_IP` before exposing TURN publicly.

## REST contract

All JSON bodies are validated with Zod. Text is sanitized by stripping tags and control characters. Errors use `{ error: { code, message, details? } }`.

Public routes need no auth:

- `GET /health` → `{ ok: true }`
- `GET /api/config` → `{ iceServers, maxVoiceSeconds, maxVideoNoteSeconds, maxVoiceBytes, maxVideoNoteBytes }`
- `POST /api/auth/register` with `{ username, email, password, displayName? }` → `{ user, accessToken, refreshToken }`
- `POST /api/auth/login` with `{ emailOrUsername, password }` → same shape
- `POST /api/auth/refresh` with `{ refreshToken }` → `{ accessToken, refreshToken }` with rotation
- `POST /api/auth/logout` with `{ refreshToken }` → `{ ok: true }`
- `GET /api/media/:id?expires=<unixSeconds>&sig=<hmacSha256>` → signed media bytes with Range support

All other routes require `Authorization: Bearer <accessToken>`:

- `GET /api/users/me` → `UserDto`
- `GET /api/users/search?q=` → `UserDto[]`
- `GET /api/conversations` → `ConversationDto[]` ordered by `updatedAt`
- `POST /api/conversations` with `{ username }` → `ConversationDto` (canonical user pair, reused if present)
- `GET /api/conversations/:id/messages?cursor=&limit=` → `{ items: MessageDto[], nextCursor }`, newest-first
- `POST /api/conversations/:id/read` → `{ ok: true }` and marks the other participant's messages `READ`
- `POST /api/messages/text` with `{ conversationId, text, clientId? }` → `MessageDto`
- `POST /api/messages/voice` multipart fields `conversationId`, `duration`, `waveform` (JSON string), optional `clientId`, and `file` → `MessageDto`
- `POST /api/messages/video-note` same fields as voice → `MessageDto`
- `GET /api/media/:id/url` → `{ url, expiresAt }`; URL form is `/api/media/:id?expires=<unixSeconds>&sig=<hmacSha256 hex>`
- `GET /api/calls/logs` → `CallLogDto[]`

Accepted upload mime types: voice `audio/webm`, `audio/mp4`, `audio/mpeg`; video note `video/webm`, `video/mp4`. Duration must be a positive finite number no greater than the configured maximum (invalid or over-limit durations are rejected); waveform values are clamped into `0..1`. `clientId` is unique per sender and makes message posts idempotent. Conversation participation is checked on every conversation-scoped route.

DTOs are JSON-safe (`Date` → ISO string):

- `UserDto { id, username, displayName, avatarUrl?, createdAt, isOnline? }`
- `MessageDto { id, conversationId, senderId, type, text?, clientId?, status, createdAt, updatedAt, media? }`, where `media` is `{ id, url, duration, mimeType, size, waveform }`
- `ConversationDto { id, otherUser, lastMessage, unreadCount, createdAt, updatedAt }`
- `CallLogDto { id, callerId, calleeId, status, startedAt, endedAt? }`

## Socket.IO contract

Connect with `io(url, { auth: { token: accessToken } })` or an `Authorization: Bearer ...` header. Server state keeps a userId → socketId presence map.

Client → server:

- `typing:start` / `typing:stop` `{ conversationId }`
- `call:invite` `{ calleeId, offer }`
- `call:respond` `{ callId, accept, answer? }`
- `call:ice` `{ callId, candidate }`
- `call:offer` `{ callId, offer }`
- `call:sdp-answer` `{ callId, answer }`
- `call:end` `{ callId }`

Server → client:

- `presence:update` `{ userId, online }`
- `typing:update` `{ conversationId, userId, isTyping }` (to others in the conversation)
- `message:new` `MessageDto`
- `message:status` `{ messageId, status, userId }`
- `call:incoming` `{ callId, callerId, offer }`
- `call:answered` `{ callId, answer }`
- `call:connected` `{ callId }`
- `call:ice` `{ callId, candidate }`
- `call:offer` `{ callId, offer }`
- `call:sdp-answer` `{ callId, answer }`
- `call:ended` `{ callId }`
- `call:rejected` `{ callId?, reason }` where reason is `offline`, `busy`, `timeout`, or `declined`
- `call:missed` `{ callId, callerId }`
- `call:state` `{ callId, state }` where state is `ringing`, `connected`, `ended`, `busy`, `offline`, or `timeout`

Calls create `CallLog` rows (`RINGING`, `CONNECTED`, `COMPLETED`, `DECLINED`, `MISSED`, `OFFLINE`, `BUSY`, `TIMEOUT`). Offline/busy invitations log immediately; unanswered invitations time out after 30 seconds. This backend performs signaling only — no audio/video media relay.

## Storage

`src/modules/media/storage.ts` defines `save`, `read`, and `delete`. The default `LocalStorage` streams uploads to `MEDIA_DIR` with a byte cap. Swap the implementation to add S3/MinIO without changing routes.

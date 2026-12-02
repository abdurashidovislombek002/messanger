# PROGRESS.md

Status after the playback fix, attachment support, deployment docs, and full automated verification pass.

- **Last updated:** 2026-12-02
- **Session rule:** read `AGENTS.md` and this file at the start of every session; update this file at the end of every task.

## Verification snapshot

| Part     | Command                 | Result |
| -------- | ----------------------- | ------ |
| backend  | `npm run build`         | Passes |
| backend  | `npm test`              | Passes: 7 files, 35 tests (temp PostgreSQL, no external DB needed) |
| backend  | `npm run lint`          | Passes |
| backend  | `npm run format:check`  | Passes |
| frontend | `npm run typecheck`     | Passes |
| frontend | `npm run build`         | Passes |
| frontend | `npm test`              | Passes: 3 files, 19 tests |
| frontend | `npm run lint`          | Passes |
| frontend | `npm run format:check`  | Passes |
| landing  | `npm run check`         | Passes: 0 errors, 0 warnings, 1 deprecation hint |
| landing  | `npm run build`         | Passes |
| landing  | `npm run lint`          | Passes |
| landing  | `npm run format:check`  | Passes |
| e2e      | `npm test` (in `e2e/`)  | Passes: 1 Chromium test (two users, realtime messages, read receipt) |

## DONE

### Playback fix

- [x] Media URLs are absolute and built from `PUBLIC_BASE_URL`, so production browsers no longer request media from the frontend origin.
- [x] Signed media URL TTL increased to 24 hours by default (`MEDIA_URL_TTL_SECONDS`), with separate signatures for full media and thumbnails.
- [x] Media routes set `Cross-Origin-Resource-Policy: cross-origin`; CORS exposes `Content-Range`, `Accept-Ranges`, `Content-Length`, and `Content-Disposition`.
- [x] HTTP Range requests return `206`/`416` correctly for seeking.
- [x] `useMediaSource` refreshes expired URLs on media error (up to 2 attempts) and exposes a Retry UI; voice notes and round videos use it.
- [x] Round video playback pauses any other active round video and handles WebM infinite duration gracefully.

### Backend

- [x] Fastify 5 app with helmet, CORS, global rate limiting, auth, multipart, structured errors, and Socket.IO on the same HTTP server.
- [x] Zod-validated environment config; `.env.example` documents media, attachment, storage, and TURN variables.
- [x] Prisma schema/migration adds `MessageAttachment` plus `MediaFile` image/video/file metadata: kind, filename, dimensions, thumbnail key/MIME, nullable duration.
- [x] `POST /api/uploads` uploads one attachment to a conversation with participant authorization, magic-byte sniffing, dangerous-extension denylist, MIME mismatch checks, size caps, and cleanup on every failure.
- [x] `POST /api/messages/attachments` links 1-10 staged media IDs to one message with a sanitized caption and idempotent `clientId`; duplicate IDs and already-attached media are rejected.
- [x] Message type inference: all images -> `IMAGE`, all videos -> `VIDEO`, mixed/generic -> `FILE`; DTOs include per-attachment `kind` and thumbnail URLs.
- [x] Image processing with Sharp (dimensions, thumbnail); best-effort ffmpeg duration/poster for video, with graceful fallback when ffmpeg is absent.
- [x] Storage abstraction supports local disk and S3/R2/Backblaze-compatible buckets via `STORAGE_DRIVER`; orphan cleanup deletes primary and thumbnail objects.
- [x] Text, voice, video note, conversation-list, and message-history DTOs share one include shape with attachments.
- [x] Auth: argon2 hashing, JWT access (15m) + refresh (30d), hashed rotating refresh tokens with reuse detection, logout revocation.
- [x] Users: `GET /api/users/me` and `GET /api/users/search`.
- [x] Conversations: list with last message/unread count, canonical user-pair create/upsert, paginated messages, mark-as-read.
- [x] Calls: presence, typing, call lifecycle, ICE forwarding, ring timeout, disconnect cleanup, call logs and `CALL` chat rows.
- [x] Delivered receipts, queued message delivery on reconnect, maintenance cleanup, health and client config endpoints.
- [x] Vitest integration suite covers auth, messaging, media (absolute URLs, CORP/CORS/range), attachments (images/thumbs/caption, types, dangerous files, MIME mismatch, authorization, duplicate/clientId cleanup), realtime, and calls.

### Frontend

- [x] React app with auth gate, session persistence, automatic token refresh, and Socket.IO lifecycle tied to auth.
- [x] Login/register UI, dark/light theme, responsive mobile-first layout.
- [x] Sidebar, conversation list, presence, typing, unread badges, user search, idempotent text send.
- [x] Voice messages: hold/tap-to-record, waveform, seek/speed, URL refresh and retry.
- [x] Round video notes: camera preview, flip, timer, circular playback, active-video pause, retry.
- [x] Attachments: paperclip multi-file picker, per-file upload progress/cancel/retry/remove, previews, caption composer, mixed batch send.
- [x] Attachment rendering: image thumbnail grid and lightbox, video player with poster, generic file download rows, missing-attachment fallback.
- [x] Attachment-aware conversation previews and `formatBytes`.
- [x] 1-to-1 video calls with incoming/outgoing UI, controls, minimize, ringtone, ICE restart, and call-state handling.
- [x] Vitest tests for text, call, voice, image attachment, and file attachment bubbles.

### Landing / delivery

- [x] Landing page mentions photo/video/file sharing and shows attachment examples in the device mockup.
- [x] `DEPLOY.md` documents Render setup, env variables, S3/R2, playback root cause, commit/push commands, and desktop/iPhone Safari QA.
- [x] Root `README.md` updated for attachment features, limits, storage, testing counts, and deployment.
- [x] `frontend/.env.example` no longer contains database/JWT values; only safe `VITE_*` values remain.
- [x] Docker Compose passes the new public base URL, media TTL, storage driver, and attachment limits.

## IN PROGRESS

- None. Automated work is complete.

## NOT STARTED

- Full manual QA on real hardware (microphone/camera, Safari iOS, cross-device/cross-network calls, TURN-relayed call, production upload/playback) - see `README.md` and `DEPLOY.md`.
- CI pipeline file (GitHub Actions) running all builds, type-checks, lint, backend tests, and E2E.
- Socket.IO Redis adapter and shared realtime state for multiple backend replicas.
- Media retention policy beyond orphan cleanup; user-facing storage controls.
- Profile editing / avatar upload; account deletion; block/report.
- Push, desktop, or email notifications.
- In-chat message search.
- OpenAPI/API reference.

## KNOWN BUGS / LIMITATIONS

1. **S3/R2 not exercised against live credentials.** The storage implementation, env validation, and cleanup paths are covered by local tests only. Verify bucket CORS and signed delivery in staging.
2. **ffmpeg/ffprobe are absent locally.** Video uploads work, but generated duration/poster metadata is best-effort. Install ffmpeg on the backend host for consistent video thumbnails.
3. **Docker not executable in this environment.** Docker CLI is not installed here, so `docker compose up`, the Dockerfiles, and nginx configs are authored but unverified locally.
4. **Lucide typings workaround.** This environment's `lucide-react` package lacks `dist/lucide-react.d.ts`; `frontend/src/types/lucide-react.d.ts` declares the icons in use. Add new icons there when needed, or reinstall the package once typings are available.
5. **Single-instance realtime.** Presence, typing, and call state are in-memory; multiple backend replicas need a Socket.IO adapter.
6. **Local disk is dev-only.** Default storage is local disk; production must use S3-compatible storage or a persistent Render disk at `MEDIA_DIR`.
7. **Tokens in `localStorage`.** Access/refresh tokens are stored client-side; use a strict CSP and short token lifetimes.
8. **No HTTPS/WSS locally.** `getUserMedia` requires `localhost` or HTTPS; production needs TLS termination.
9. **Secret rotation.** Old committed frontend env values contained database/JWT-like credentials. They were removed from `frontend/.env.example`; rotate any real values that were ever deployed.
10. **Lighthouse not rerun after the landing copy/mockup changes.** Re-run against the production build.

## NEXT STEPS

1. Deploy with `DEPLOY.md`, using S3/R2 storage and the correct `PUBLIC_BASE_URL` / `CORS_ORIGIN`.
2. Execute the desktop and iPhone Safari QA checklists in `DEPLOY.md`.
3. Verify Docker Compose and the Dockerfiles on a Docker-enabled machine.
4. Add CI (GitHub Actions) for lint, format check, builds, backend tests, frontend tests, and Playwright E2E.
5. Add a Socket.IO Redis adapter before scaling horizontally.
6. Re-run Lighthouse on the updated landing page.

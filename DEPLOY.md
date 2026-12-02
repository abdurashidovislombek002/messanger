# Deployment

Production layout: PostgreSQL, one backend web service, and static frontend/landing sites. The backend handles API, WebSockets, and signed media delivery.

## Playback root cause

Voice notes and round videos failed in production because the app returned relative media paths and the browser requested them from the frontend origin. Signed URLs also expired after 15 minutes with no recovery path, Helmet's `Cross-Origin-Resource-Policy: same-origin` blocked cross-origin media, and the CORS config did not expose range headers. The fix returns absolute `PUBLIC_BASE_URL` media URLs, defaults signatures to 24 hours, allows cross-origin media responses, exposes `Content-Range`/`Accept-Ranges`, supports `206` range requests, and refreshes expired URLs from `useMediaSource` with a retry UI.

## Render

### 1. PostgreSQL

Create a Render PostgreSQL instance in the same region as the backend. Copy its internal connection string into `DATABASE_URL`.

### 2. Backend web service

- Root directory: `backend`
- Runtime: Node 20+
- Build command: `npm ci && npm run build`
- Start command: `npx prisma migrate deploy && npm start`
- Health check path: `/health`

Required environment variables:

```text
NODE_ENV=production
DATABASE_URL=<Render internal PostgreSQL URL>
JWT_ACCESS_SECRET=<long random value>
JWT_REFRESH_SECRET=<different long random value>
MEDIA_SIGNING_SECRET=<another long random value>
PUBLIC_BASE_URL=https://<backend-service>.onrender.com
CORS_ORIGIN=https://<frontend-site>.onrender.com,https://<custom-domain>
STORAGE_DRIVER=s3
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=<bucket>
S3_ACCESS_KEY_ID=<key>
S3_SECRET_ACCESS_KEY=<secret>
S3_FORCE_PATH_STYLE=true
```

Optional tuning variables:

```text
MEDIA_URL_TTL_SECONDS=86400
MAX_IMAGE_BYTES=10000000
MAX_VIDEO_BYTES=100000000
MAX_FILE_BYTES=25000000
MAX_ATTACHMENTS=10
MAX_VOICE_BYTES=15000000
MAX_VIDEO_NOTE_BYTES=50000000
MAX_VOICE_SECONDS=60
MAX_VIDEO_NOTE_SECONDS=60
STUN_URL=stun:stun.l.google.com:19302
TURN_URL=turn:<host>:3478?transport=udp
TURN_USERNAME=<turn-user>
TURN_CREDENTIAL=<turn-password>
```

Notes:

- `PUBLIC_BASE_URL` must be the public backend HTTPS origin, without a trailing slash. Media URLs are built from it.
- `CORS_ORIGIN` is a comma-separated allowlist. Include every frontend origin (apex, `www`, Render URL).
- Use S3-compatible storage (Cloudflare R2, Backblaze B2, AWS S3, MinIO). Local disk is dev-only: Render filesystem changes are lost on deploy/restart unless a persistent disk is mounted at `MEDIA_DIR`.
- Run a single backend instance unless a Socket.IO adapter and shared realtime state are added.
- Rotate any database or JWT credentials that were previously placed in committed env examples.

### 3. Frontend static site

- Root directory: `frontend`
- Build command: `npm ci && npm run build`
- Publish directory: `dist`
- Environment variable: `VITE_API_URL=https://<backend-service>.onrender.com`

The frontend connects Socket.IO to the same URL. Add the frontend URL to the backend `CORS_ORIGIN`.

### 4. Landing static site

- Root directory: `landing`
- Build command: `npm ci && npm run build`
- Publish directory: `dist`
- Environment variables:
  - `PUBLIC_APP_URL=https://<frontend-site>`
  - `SITE_URL=https://<landing-site>`

## Commit and push

```powershell
cd C:\Users\islom\OneDrive\Desktop\Messanger\messenger
git status
git add backend frontend landing docker-compose.yml README.md PROGRESS.md DEPLOY.md
git commit -m "Fix media playback and add attachment sharing"
git push origin main
```

Verify the secret scan before pushing:

```powershell
git diff --cached
git grep -n -i "secret\|password\|token\|database_url" -- ":!*.example" ":!package-lock.json"
```

## Manual QA checklist

Desktop (Chrome/Edge) and iPhone Safari:

- [ ] Log in as two users and verify text, voice notes, and round video notes still send/play.
- [ ] Leave a conversation idle past the signed URL TTL, or temporarily set `MEDIA_URL_TTL_SECONDS=60`, then play an old voice/video note. It should refresh automatically or recover via Retry.
- [ ] Seek within a voice note and a video attachment; playback should continue (HTTP `206`).
- [ ] Send 1, 2, and 6 images at once; verify grid, thumbnails, lightbox, caption, and download of the original.
- [ ] Send a video attachment with a poster; verify playback and fullscreen behavior.
- [ ] Send a PDF/ZIP; verify filename, size, download disposition, and that the link opens without exposing another conversation.
- [ ] Cancel an upload, retry a failed upload, remove a queued file, and send a mixed batch.
- [ ] Try an oversized file and a disguised extension; both should be rejected with a clear error.
- [ ] iPhone Safari: record a voice note, record a round video note, and upload a photo from the library. Verify playback after screen lock/unlock.
- [ ] Verify media still loads after a backend redeploy and after signing keys/origin config changes.
- [ ] Confirm cross-origin media requests show the expected `Content-Range`, `Accept-Ranges`, and `Content-Disposition` headers in DevTools.

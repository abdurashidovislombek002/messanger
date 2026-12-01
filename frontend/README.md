# Messenger frontend

React + Vite + TypeScript + Tailwind CSS client for the Messenger API. Mobile-first layout, dark/light themes, voice and video notes, and WebRTC calls.

## Setup

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The dev server runs at `http://localhost:5173`.

## Environment

- `VITE_API_URL` — API origin, defaults to `http://localhost:3000`. Socket.IO connects to this origin as well.
- `VITE_APP_NAME` — display name shown on the auth screen.

## Browser permissions

Allow these when prompted:

- **Microphone** — voice messages and call audio.
- **Camera** — round video notes and video calls. The front camera is used by default; use the flip button to switch.
- **Fullscreen/autoplay** — incoming call tone is generated with Web Audio, and may require a user interaction before sound can play on some mobile browsers.

HTTPS (or localhost) is required for `getUserMedia` in most browsers. `MediaRecorder` falls back from WebM/Opus to MP4 on Safari/iOS.

## Scripts

```bash
npm run dev        # start Vite on port 5173
npm run build      # typecheck + production bundle
npm run preview    # preview the production bundle
npm run typecheck  # tsc -b only
```

Frontend only: all data and signaling go through the documented REST API and Socket.IO events.

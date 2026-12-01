# Messenger Landing

Independent Astro + Tailwind landing page for Messenger. It shares no code with `frontend/` or `backend/`.

## Setup

1. Copy environment file:
   ```bash
   cp .env.example .env
   ```
   On PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```

## Commands

- `npm run dev` - start dev server on `http://localhost:4321`
- `npm run build` - create production build
- `npm run preview` - preview production build

## Environment

- `PUBLIC_APP_URL` - Messenger app URL used by all CTA links (fallback: `http://localhost:5173`)
- `SITE_URL` - canonical/site URL used by Astro config (fallback: `http://localhost:4321`)

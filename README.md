# Droplr (web)

Share files and notes with people nearby, or in a room with a QR code. No app, no account. Everything is deleted after 20 minutes.

Live at https://droplr.aboubakarisar.tech

## How it fits together
- **This repo:** React + Vite + Tailwind v4, served as static files by the Cloudflare Worker `droplr-web` (`wrangler.jsonc`).
- **API:** [droplr-api](https://github.com/AboubakarArisar/droplr-api), Hono on Cloudflare Workers with Durable Objects (data, live updates, expiry) and a private R2 bucket (files, via presigned URLs).
- **Privacy:** password files and private rooms are encrypted in the browser (`src/crypto.js`); the server never sees their names, contents or keys.
- **PWA:** `public/manifest.webmanifest` and `public/sw.js` (offline shell, share target).

## Develop
```sh
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # node --test
pnpm lint
```
By default the app talks to the live API. To use another one, create `.env.local`:
```sh
VITE_DROPLR_API=https://droplr-api.paperbench.workers.dev/api   # or http://localhost:8787/api
```
The API only accepts browser requests from its allowed origins (`localhost:5173` included). Delete `.env.local` before a production build.

## Deploy
```sh
pnpm build
pnpm --dir ../droplr-api exec wrangler deploy --config "$(pwd)/wrangler.jsonc"
```

## Specs
Features are specified before they are built; see the `specs` folder next to this repo.

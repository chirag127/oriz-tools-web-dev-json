# PWABuilder packaging — oriz JSON

- Live URL: https://oriz.in/apps/json/
- Android package id: `in.oriz.json`
- Signing SHA-256: `0C:82:DB:11:57:7E:21:8D:62:1E:54:DF:3B:33:D1:29:6E:77:56:80:36:22:C1:99:36:DF:03:D3:6F:0D:30:36`

The former origin used https://json.oriz.in/.well-known/assetlinks.json. Packaging for the new origin requires the matching association at https://oriz.in/.well-known/assetlinks.json; the app-local copy does not establish origin verification. Root association staging is owned by the umbrella site.

## Steps

PWABuilder.com -> enter URL `https://oriz.in/apps/json/` -> Package For Stores -> Android (use existing signing key, package `in.oriz.json`) / Windows / iOS.

## PWA facts

- Installable: manifest `/apps/json/manifest.webmanifest` + service worker `/apps/json/sw.js` (workbox precache, autoUpdate) + HTTPS + icons (192/256/384/512 + 512 maskable + SVG).
- Offline: app shell precached; AI (g4f) calls are runtime-cached NetworkFirst — AI still needs network, shell works offline.
- Screenshots: `/apps/json/screenshots/desktop.png` (wide) + `/apps/json/screenshots/mobile.png` (narrow) — required by Play + PWABuilder.

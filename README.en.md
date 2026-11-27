<p align="center">
  <img src="docs/screenshots/logo.png" alt="YESpomo Logo" width="84" />
</p>

# YESpomo

[简体中文](README.md) | English

[![CI](https://github.com/1Beyond1/YESpomo/actions/workflows/ci.yml/badge.svg)](https://github.com/1Beyond1/YESpomo/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Calm focus, steady progress. **YESpomo** is a self-hosted, minimalist editorial Pomodoro timer, ambient desk clock, and study companion Web / PWA application crafted for postgraduate exam preparation as the sibling app to [YESword](https://github.com/1Beyond1/YESword).

Author & Maintainer: [1Beyond1](https://github.com/1Beyond1) · [Repository](https://github.com/1Beyond1/YESpomo) · [Changelog](CHANGELOG.md)

**Current Version: v0.3.1** — Designed for desktop, tablet (standing desk clock), and mobile browsers with PWA home-screen support. Ships with a drift-free Web Worker timer engine, Pomodoro / Stopwatch / Full Exam modes with desktop keyboard shortcuts, cloud-synced DIY wallpapers & live component customizer (mechanical ring / editorial cover / retro flip clock, card materials, 6 muted accent palettes, and module toggles), zero-CDN Web Audio ambient mixer & warm chimes, exam countdown & inline subject/task management, weekly balance insights & interactive 16-week focus heatmap, high-DPI check-in poster exports, a private study companion room with quiet cheers & daily notes, full JSON backup export, and single-command Docker Compose + Caddy deployment.

## Interface Preview

### Warm Parchment (Light Mode) · Editorial Focus Canvas

Warm parchment stationery aesthetics paired with a 60-tick mechanical SVG progress dial and tabular monospace digits (`JetBrains Mono`), featuring a subtle top companion note banner, persistent exam countdown sidebar, and one-click access to the ambient mixer and fullscreen desk clock.

![Warm Parchment Focus Canvas](docs/screenshots/focus-light.png)

### Roasted Charcoal (Dark Mode) · Evening Immersion

One-click warm dark charcoal palette designed for long evening study sessions with gentle contrast and restrained terracotta / sage visual cues.

![Roasted Charcoal Dark Mode](docs/screenshots/focus-dark.png)

### Studio Customizer · Cloud DIY Wallpaper & Retro Flip Clock

Upload custom wallpapers synced across devices or pick from 6 atmospheric presets, and customize the clock component (mechanical ring / editorial cover / retro flip tiles), frosted card surface, and 6 muted accent palettes live.

![Customized Desk with Retro Flip Clock](docs/screenshots/focus-custom.png)

## Key Features

### 1. Drift-Free Precision Timer & Exam-Ready Modes

- **Anti-Throttle Timer Engine**: Driven by an inline Web Worker and absolute timestamps (`endsAt` / `startedAt`) with `visibilitychange` reconciliation and `localStorage` persistence — switching tabs, refreshing, or waking a tablet never loses a second. Browser tab titles mirror the live countdown.
- **Three Study Modes**: Classic & exam-paced Pomodoro presets (`25/5`, `50/10`, `45/10`, `90/15` + long-break cycles), uninterrupted Stopwatch mode for full past-paper sets, and timed Mock Exam mode (`180 / 120 / 90` minutes).
- **Immersive Fullscreen Desk Clock & Shortcuts**: Expands into a distraction-free desk clock with automatic `Screen Wake Lock` support, decoupled from OS fullscreen for comfortable split-screen study. Supports desktop shortcuts: `Space` (play/pause), `F` (fullscreen), `M` (ambient toggle), `1–4` (switch subjects), and `?` (shortcut legend).

### 2. Zero-Dependency Web Audio Chimes & Ambient Mixer

- **Procedural Multi-Track White Noise**: Synthesizes 4 seamless mixable ambient tracks locally via Web Audio API (`Rain`, `Warm Brown Study Noise`, `Fireplace`, `Soft Pink Noise`) with individual sliders and smooth gain fades — zero external audio CDN required.
- **Gentle Completion Chimes & Reflection**: Choose from `Singing Bowl`, `Woodblock Chime`, `Soft Piano`, or `Mute`, paired with desktop notifications and a calm post-session reflection modal.

### 3. Exam Countdown, Task Linking & Visual Check-In Posters

- **Subjects & Linked Todos**: Pre-seeded with muted earth-tone exam subjects (`Math`, `English`, `Major`, `Politics`) with inline editing for subjects and todos, weekly hour goals, one-click focus launch, bulk completed-task cleanup, and manual session backfill.
- **Weekly Insights, Interactive Heatmap & Posters**: Automatic 7-day delta and subject balance insights, interactive 16-week terracotta heatmap (click any day cell to filter that day's session journal), subject allocation, 14-day trend, timezone-accurate 24-hour rhythm chart, and client-side HTML5 Canvas `1080×1440` PNG check-in posters in light and dark themes.

### 4. Study Companion Room, Quiet Cheers & Data Ownership

- **Private Companion Pairing & Quiet Cheers**: Connect via a 6-character friend code (e.g., `YP-7K3M`) to view live focusing status, today's minutes, and streaks, send quiet one-tap cheers (`Warm Tea`, `Study Lamp`, `Break Reminder`, `Silent Cheer`) without interrupting focus, and pin warm daily notes onto your partner's Focus page.
- **Offline Queue, Password Self-Service & JSON Backup**: Persistent background sync queue with `client_id` idempotency, self-service password change, one-click full JSON backup export, and rounded transparent + maskable PNG PWA icons (`180px`, `192px`, `512px`).

## Local Setup & Development

Requires **Node.js 24.11+ (24.x)** with `npm` workspaces and `package-lock.json` (uses Node 24's built-in `node:sqlite`, requiring zero external database servers or native C++ build toolchains):

```sh
npm ci
npm run build -w @yespomo/shared
npm run typecheck
npm test
npm run build
npm start
```

Open [http://localhost:3002](http://localhost:3002). On first boot, the server initializes SQLite and seeds a demo account (`demo` / `yespomo123`) paired with a sample study companion (`companion`), complete with 21 days of focus sessions and encouragement notes. Runtime data is stored under the git-ignored `/data/` directory.

Common development scripts:

```sh
npm run dev          # Run web (5174) and API (3002) concurrently with hot reload
npm run dev:api      # Run backend dev server only (Hono + tsx watch)
npm run dev:web      # Run Vite frontend dev server only (/api proxied to 3002)
npm run typecheck    # TypeScript check across shared, api, and web
npm test             # Run full API integration test suite (:memory: SQLite)
npm run build        # Build shared, api, and production web bundle
npm start            # Start production server serving both API and built web SPA
```

## VPS Deployment & Environment Variables

Deploy with automatic HTTPS via Docker Compose + Caddy (HTTPS is required for PWA installation, Wake Lock, and Notifications). Default port `3002` sits cleanly alongside YESword (`3001`) on the same host:

```sh
cp .env.example .env
# Edit .env with your YESPOMO_DOMAIN and a strong random JWT_SECRET
docker compose up -d --build
```

Key environment variables (see [.env.example](.env.example)):

| Variable | Default | Description |
| --- | --- | --- |
| `YESPOMO_DOMAIN` | `:80` | Domain for Caddy auto-HTTPS (defaults to HTTP port 80 if omitted) |
| `PORT` | `3002` | Internal HTTP server port |
| `TZ` | `Asia/Shanghai` | Container and server log timezone |
| `NODE_ENV` | `development` | Runtime mode (`production` inside Docker) |
| `JWT_SECRET` | dev fallback | Secret key for signing JWTs (**must be replaced with a ≥32-char random string in production**) |
| `INVITE_CODE` | empty | Optional invite code required for new registrations; leave blank for open sign-up |
| `SEED_DEMO` | local `true` / Docker `false` | Seed demo & companion accounts on empty DB boot (keep `false` on private VPS to hide the demo login button) |
| `DB_PATH` | `./data/yespomo.db` | SQLite (WAL mode) database file path |
| `WALLPAPER_DIR` | `<dbDir>/wallpapers` | Storage directory for cloud-synced DIY wallpapers (`/app/data/wallpapers` inside Docker volume) |
| `CORS_ORIGIN` | `*` | Allowed CORS origin (keep `*` or specify your domain for single-origin hosting) |
| `WEB_DIST_DIR` | auto-detected `apps/web/dist` | Directory of built SPA static assets served by the API in production |

> Operations note: Never run `docker compose down -v` if you want to preserve user data in the `yespomo_data` volume; back up `yespomo.db` regularly. When co-hosting alongside [YESword](https://github.com/1Beyond1/YESword), you can proxy `pomo.yourdomain.com` to `yespomo:3002` within a shared Caddyfile.

## Architecture & Directory Layout

Monorepo sharing TypeScript contracts, Zod schemas, and study presets via `@yespomo/shared`:

```text
packages/shared/   Shared TypeScript DTOs, Zod schemas, exam presets, and date utilities
apps/api/          Hono + Node 24 native SQLite API, stats aggregation, companion presence, and tests
apps/web/          React 19 + Vite + Tailwind CSS v4 + Framer Motion frontend, timer/audio engines & PWA assets
docs/screenshots/  App logo and README interface preview screenshots
```

- [Changelog](CHANGELOG.md) · [License](LICENSE)

## License

- Original YESpomo source code is licensed under the [MIT License](LICENSE), Copyright (c) 2026 1Beyond1. Third-party dependencies retain their respective licenses.

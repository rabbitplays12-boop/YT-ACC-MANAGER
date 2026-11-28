# YT Control Center (Web Workspace)

**YT Control Center** is a multi-account YouTube workspace built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, **SQLite (`better-sqlite3`)**, **Firebase Google OAuth**, and **YouTube Data API v3**.

## Architecture & Important Platform Notes

- **Multi-Account Official Google OAuth**: Accounts sign in using Firebase Auth `GoogleAuthProvider` (`prompt: select_account`) requesting `youtube.readonly`, `userinfo.profile`, and `userinfo.email`.
- **In-Memory OAuth Token Isolation**: Each connected Google account's OAuth Bearer token is cached strictly in memory (`Map<googleSub, token>`), never written to `localStorage`, `sessionStorage`, or plaintext database tables. Account metadata, per-account tabs, saved videos, personal notes, comment drafts, and workspace history persist in SQLite (`./data/yt-control-center.db`).
- **Why API Workspace + Embedded Watch Player Instead of a Full-Site Iframe**: `youtube.com` and `studio.youtube.com` enforce `X-Frame-Options: SAMEORIGIN`, and standard web apps cannot isolate separate Google login cookie jars inside third-party iframes. YT Control Center therefore combines authenticated YouTube Data API v3 endpoints (Home, Search, Subscriptions, Playlists, Channel, Videos, Studio overview) with the official YouTube IFrame video player (`https://www.youtube.com/embed/{videoId}`) and direct external links to `youtube.com` / `studio.youtube.com`.

## Local Setup & Running

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the full-stack dev server (Express + SQLite + Vite on port 3000):
   ```bash
   npm run dev
   ```
3. Run unit tests:
   ```bash
   npx --yes tsx --test src/utils/*.test.ts
   ```
4. Build for production:
   ```bash
   npm run build
   npm run start
   ```

# YT Control Center (Web Workspace)

**YT Control Center** is a multi-account YouTube workspace built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, **PostgreSQL** (`pg` — Neon / Supabase free-tier compatible for Vercel), **Firebase Google OAuth**, and **YouTube Data API v3**.

## Architecture & Important Platform Notes

- **Multi-Account Official Google OAuth**: Accounts sign in using Firebase Auth `GoogleAuthProvider` (`prompt: select_account`) requesting `youtube.readonly`, `userinfo.profile`, and `userinfo.email`.
- **In-Memory OAuth Token Isolation**: Each connected Google account's OAuth Bearer token is cached strictly in memory (`Map<googleSub, token>`), never written to `localStorage`, `sessionStorage`, or plaintext database tables. Account metadata, per-account tabs, saved videos, personal notes, comment drafts, and workspace history persist in PostgreSQL (`DATABASE_URL`) in production or `./data/yt-control-center-store.json` in local dev when `DATABASE_URL` is unset.
- **Vercel Serverless Ready**: `api/index.ts` exports the Express API (`server/app.ts`) for Vercel Serverless Functions, and `vercel.json` builds the React frontend (`dist/`) and rewrites `/api/*` requests to `/api/index`.

## Deploying on Vercel (Hobby Free Plan)

1. **Sync to GitHub** using Google AI Studio's GitHub export/push option and import the repository in **Vercel**.
2. **Provision a Free-Tier PostgreSQL Database**:
   - In your Vercel Project → **Storage** (or **Marketplace**), add **Neon** (free tier) or **Supabase** (free tier).
   - Ensure `DATABASE_URL` (or `POSTGRES_URL`) is set in **Project Settings → Environment Variables**. Tables and indexes are created automatically on first request.
3. **Authorize Your Vercel Domain for Google OAuth** (project `gen-lang-client-0404527630`):
   - **Firebase Console → Authentication → Settings → Authorized domains**: add `your-project.vercel.app`.
   - **Google Cloud Console → APIs & Services → Credentials** (OAuth client `699734614790-587luqifg86m7jp2p73j8b4e0naji12h.apps.googleusercontent.com`): add `https://your-project.vercel.app` under **Authorized JavaScript origins**.
   - Keep personal Google accounts listed under **Test users** (`OAuth consent screen` / `Audience`) and **YouTube Data API v3** enabled.

## Local Development & Verification

```bash
npm install
npm run dev
npm run lint
npm run build
npx --yes tsx --test src/utils/*.test.ts
```

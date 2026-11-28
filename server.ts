import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearWatchHistory,
  createCommentDraft,
  DB_PATH,
  deleteCommentDraft,
  deleteSavedVideo,
  getAccountById,
  getActiveAccountId,
  getAppSettings,
  listAccounts,
  listActivity,
  listCommentDrafts,
  listSavedVideos,
  listTabsForAccount,
  listWatchHistory,
  logActivity,
  recordWatchHistory,
  removeAccount,
  replaceTabsForAccount,
  saveAppSettings,
  saveVideoForAccount,
  seedPreviewWorkspace,
  setActiveAccountId,
  updateAccountLabel,
  updateCommentDraft,
  updateSavedVideo,
  upsertGoogleAccount,
} from './server/db.ts';
import { youtubeRouter } from './server/youtubeProxy.ts';
import type { CommentDraftStatus, WorkspaceTab } from './src/types.ts';
import { buildCanonicalYouTubeUrl, extractYouTubeVideoId } from './src/utils/youtubeUrl.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '1mb' }));

// Health & DB info
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, dbPath: DB_PATH });
});

// Bootstrap full persisted workspace state
app.get('/api/workspace', (_req, res) => {
  const accounts = listAccounts();
  let activeAccountId = getActiveAccountId();
  if (!activeAccountId || !accounts.some((a) => a.id === activeAccountId)) {
    activeAccountId = accounts[0]?.id ?? null;
    if (activeAccountId) setActiveAccountId(activeAccountId);
  }
  const settings = getAppSettings();
  const activeAccount = activeAccountId ? getAccountById(activeAccountId) : null;
  const tabs = activeAccountId ? listTabsForAccount(activeAccountId) : [];
  const savedVideos = activeAccountId ? listSavedVideos(activeAccountId) : [];
  const commentDrafts = activeAccountId ? listCommentDrafts(activeAccountId) : [];
  const watchHistory = activeAccountId ? listWatchHistory(activeAccountId) : [];
  const activity = listActivity(20);

  res.json({
    accounts,
    activeAccountId,
    activeAccount,
    tabs,
    savedVideos,
    commentDrafts,
    watchHistory,
    activity,
    settings,
    dbPath: DB_PATH,
  });
});

// Seed local preview accounts explicitly requested by user or ?autostart=1
app.post('/api/accounts/seed-preview', (_req, res) => {
  const accounts = seedPreviewWorkspace();
  const activeAccountId = getActiveAccountId() ?? accounts[0]?.id ?? null;
  res.json({ accounts, activeAccountId });
});

// Connect or refresh a Google account (non-secret metadata only; OAuth token stays in client memory)
app.post('/api/accounts/connect', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const googleSub = String(body.googleSub ?? '').trim();
  const displayName = String(body.displayName ?? '').trim();
  if (!googleSub || !displayName) {
    res.status(400).json({ error: 'googleSub and displayName are required.' });
    return;
  }

  const account = upsertGoogleAccount({
    googleSub,
    displayName,
    email: String(body.email ?? ''),
    avatarUrl: String(body.avatarUrl ?? ''),
    channelId: String(body.channelId ?? ''),
    channelTitle: String(body.channelTitle ?? ''),
    channelHandle: String(body.channelHandle ?? ''),
    channelDescription: String(body.channelDescription ?? ''),
    channelThumbnail: String(body.channelThumbnail ?? ''),
    subscriberCount: Number(body.subscriberCount ?? 0),
    videoCount: Number(body.videoCount ?? 0),
    viewCount: Number(body.viewCount ?? 0),
    uploadsPlaylistId: String(body.uploadsPlaylistId ?? ''),
    isPreview: false,
  });

  res.json({ account });
});

// Switch active account
app.post('/api/accounts/:id/select', (req, res) => {
  const account = getAccountById(req.params.id);
  if (!account) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  setActiveAccountId(account.id);
  logActivity(account.id, 'Switched Account', `Activated ${account.localLabel || account.displayName}`);
  const tabs = listTabsForAccount(account.id);
  const savedVideos = listSavedVideos(account.id);
  const commentDrafts = listCommentDrafts(account.id);
  const watchHistory = listWatchHistory(account.id);
  const activity = listActivity(20);
  res.json({ account, tabs, savedVideos, commentDrafts, watchHistory, activity });
});

// Rename account locally
app.patch('/api/accounts/:id', (req, res) => {
  const localLabel = String((req.body as Record<string, unknown>).localLabel ?? '');
  const updated = updateAccountLabel(req.params.id, localLabel);
  if (!updated) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ account: updated });
});

// Remove account
app.delete('/api/accounts/:id', (req, res) => {
  const deleted = removeAccount(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ ok: true, activeAccountId: getActiveAccountId() });
});

// Save per-account tabs
app.put('/api/accounts/:id/tabs', (req, res) => {
  const body = req.body as { tabs?: WorkspaceTab[] };
  if (!Array.isArray(body.tabs) || body.tabs.length === 0) {
    res.status(400).json({ error: 'At least one tab is required.' });
    return;
  }
  const tabs = replaceTabsForAccount(req.params.id, body.tabs);
  res.json({ tabs });
});

// Saved Videos CRUD
app.get('/api/accounts/:id/saved-videos', (req, res) => {
  res.json({ savedVideos: listSavedVideos(req.params.id) });
});

app.post('/api/accounts/:id/saved-videos', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const rawUrl = String(body.url ?? body.videoId ?? '').trim();
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    res.status(400).json({ error: 'Invalid YouTube video URL or ID.' });
    return;
  }

  const saved = saveVideoForAccount({
    accountId: req.params.id,
    videoId,
    url: buildCanonicalYouTubeUrl(videoId),
    title: String(body.title ?? '').trim() || `YouTube Video (${videoId})`,
    channelTitle: String(body.channelTitle ?? '').trim(),
    thumbnailUrl: String(body.thumbnailUrl ?? '').trim() || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    folder: String(body.folder ?? 'Research'),
    notes: String(body.notes ?? ''),
  });
  res.status(201).json({ savedVideo: saved });
});

app.patch('/api/accounts/:id/saved-videos/:videoRowId', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const updated = updateSavedVideo(req.params.videoRowId, req.params.id, {
    folder: body.folder !== undefined ? String(body.folder) : undefined,
    notes: body.notes !== undefined ? String(body.notes) : undefined,
    title: body.title !== undefined ? String(body.title) : undefined,
  });
  if (!updated) {
    res.status(404).json({ error: 'Saved video not found.' });
    return;
  }
  res.json({ savedVideo: updated });
});

app.delete('/api/accounts/:id/saved-videos/:videoRowId', (req, res) => {
  const ok = deleteSavedVideo(req.params.videoRowId, req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Saved video not found.' });
    return;
  }
  res.json({ ok: true });
});

// Comment Drafts CRUD
app.get('/api/accounts/:id/drafts', (req, res) => {
  res.json({ commentDrafts: listCommentDrafts(req.params.id) });
});

app.post('/api/accounts/:id/drafts', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const content = String(body.content ?? '').trim();
  if (!content) {
    res.status(400).json({ error: 'Comment draft text cannot be empty.' });
    return;
  }

  const rawUrl = String(body.videoUrl ?? body.videoId ?? '').trim();
  const parsedId = rawUrl ? extractYouTubeVideoId(rawUrl) : null;
  const videoId = parsedId ?? String(body.videoId ?? '');
  const videoUrl = parsedId ? buildCanonicalYouTubeUrl(parsedId) : rawUrl;

  const status = String(body.status ?? 'draft');
  const validStatus: CommentDraftStatus =
    status === 'ready' || status === 'posted' ? status : 'draft';

  const draft = createCommentDraft({
    accountId: req.params.id,
    videoId,
    videoTitle: String(body.videoTitle ?? '').trim(),
    videoUrl,
    category: String(body.category ?? 'General'),
    content,
    status: validStatus,
  });
  res.status(201).json({ commentDraft: draft });
});

app.patch('/api/accounts/:id/drafts/:draftId', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const statusStr = body.status !== undefined ? String(body.status) : undefined;
  const status: CommentDraftStatus | undefined =
    statusStr === 'draft' || statusStr === 'ready' || statusStr === 'posted' ? statusStr : undefined;

  const updated = updateCommentDraft(req.params.draftId, req.params.id, {
    content: body.content !== undefined ? String(body.content) : undefined,
    category: body.category !== undefined ? String(body.category) : undefined,
    status,
    videoTitle: body.videoTitle !== undefined ? String(body.videoTitle) : undefined,
    videoUrl: body.videoUrl !== undefined ? String(body.videoUrl) : undefined,
  });
  if (!updated) {
    res.status(404).json({ error: 'Comment draft not found.' });
    return;
  }
  res.json({ commentDraft: updated });
});

app.delete('/api/accounts/:id/drafts/:draftId', (req, res) => {
  const ok = deleteCommentDraft(req.params.draftId, req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Comment draft not found.' });
    return;
  }
  res.json({ ok: true });
});

// Watch History per account
app.get('/api/accounts/:id/history', (req, res) => {
  res.json({ watchHistory: listWatchHistory(req.params.id) });
});

app.post('/api/accounts/:id/history', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const itemType = String(body.itemType ?? 'video');
  if (!['video', 'search', 'channel', 'playlist'].includes(itemType)) {
    res.status(400).json({ error: 'Invalid history itemType.' });
    return;
  }
  const itemId = String(body.itemId ?? '').trim();
  const title = String(body.title ?? '').trim();
  if (!itemId || !title) {
    res.status(400).json({ error: 'itemId and title are required.' });
    return;
  }

  const entry = recordWatchHistory({
    accountId: req.params.id,
    itemType: itemType as 'video' | 'search' | 'channel' | 'playlist',
    itemId,
    title,
    subtitle: String(body.subtitle ?? ''),
    thumbnailUrl: String(body.thumbnailUrl ?? ''),
    url: String(body.url ?? ''),
  });
  res.status(201).json({ entry });
});

app.delete('/api/accounts/:id/history', (req, res) => {
  clearWatchHistory(req.params.id);
  res.json({ ok: true });
});

// Settings
app.patch('/api/settings', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const next = saveAppSettings({
    theme: body.theme === 'light' || body.theme === 'dark' ? body.theme : undefined,
    defaultSection: typeof body.defaultSection === 'string' ? (body.defaultSection as never) : undefined,
    density: body.density === 'compact' || body.density === 'comfortable' ? body.density : undefined,
    openExternalInNewTab:
      typeof body.openExternalInNewTab === 'boolean' ? body.openExternalInNewTab : undefined,
  });
  res.json({ settings: next });
});

// Activity feed
app.get('/api/activity', (_req, res) => {
  res.json({ activity: listActivity(25) });
});

// YouTube Data API v3 proxy & oEmbed
app.use('/api/yt', youtubeRouter);

// Serve frontend (Vite middleware in dev, dist/ in production)
const port = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`YT Control Center server running on http://0.0.0.0:${port}`);
  });
}

startServer();

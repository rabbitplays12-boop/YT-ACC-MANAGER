import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Account,
  ActivityItem,
  AppSettings,
  CommentDraft,
  CommentDraftStatus,
  SavedVideo,
  TabHistoryEntry,
  WatchHistoryItem,
  WorkspaceRoute,
  WorkspaceSection,
  WorkspaceTab,
} from '../src/types.ts';

const defaultDbPath = path.resolve(process.cwd(), 'data', 'yt-control-center.db');
export const DB_PATH = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : defaultDbPath;

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    google_sub TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    local_label TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    channel_id TEXT NOT NULL DEFAULT '',
    channel_title TEXT NOT NULL DEFAULT '',
    channel_handle TEXT NOT NULL DEFAULT '',
    channel_description TEXT NOT NULL DEFAULT '',
    channel_thumbnail TEXT NOT NULL DEFAULT '',
    subscriber_count INTEGER NOT NULL DEFAULT 0,
    video_count INTEGER NOT NULL DEFAULT 0,
    view_count INTEGER NOT NULL DEFAULT 0,
    uploads_playlist_id TEXT NOT NULL DEFAULT '',
    is_preview INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_accessed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS account_tabs (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    route_json TEXT NOT NULL,
    history_json TEXT NOT NULL,
    history_index INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS watch_history (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    item_type TEXT NOT NULL,
    item_id TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    visited_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_videos (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    video_id TEXT NOT NULL,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    channel_title TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT NOT NULL DEFAULT '',
    folder TEXT NOT NULL DEFAULT 'Research',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS comment_drafts (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    video_id TEXT NOT NULL DEFAULT '',
    video_title TEXT NOT NULL DEFAULT '',
    video_url TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'General',
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_log (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tabs_account ON account_tabs(account_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_history_account ON watch_history(account_id, visited_at DESC);
  CREATE INDEX IF NOT EXISTS idx_saved_account ON saved_videos(account_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_drafts_account ON comment_drafts(account_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at DESC);
`);

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultSection: 'home',
  density: 'comfortable',
  openExternalInNewTab: true,
};

function mapAccountRow(row: Record<string, unknown>): Account {
  return {
    id: String(row.id),
    googleSub: String(row.google_sub),
    displayName: String(row.display_name),
    localLabel: String(row.local_label ?? ''),
    email: String(row.email ?? ''),
    avatarUrl: String(row.avatar_url ?? ''),
    channelId: String(row.channel_id ?? ''),
    channelTitle: String(row.channel_title ?? ''),
    channelHandle: String(row.channel_handle ?? ''),
    channelDescription: String(row.channel_description ?? ''),
    channelThumbnail: String(row.channel_thumbnail ?? ''),
    subscriberCount: Number(row.subscriber_count ?? 0),
    videoCount: Number(row.video_count ?? 0),
    viewCount: Number(row.view_count ?? 0),
    uploadsPlaylistId: String(row.uploads_playlist_id ?? ''),
    isPreview: Number(row.is_preview ?? 0) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    lastAccessedAt: String(row.last_accessed_at),
  };
}

function mapTabRow(row: Record<string, unknown>): WorkspaceTab {
  let route: WorkspaceRoute = { section: 'home' };
  let history: TabHistoryEntry[] = [];
  try {
    route = JSON.parse(String(row.route_json)) as WorkspaceRoute;
  } catch {
    route = { section: 'home' };
  }
  try {
    history = JSON.parse(String(row.history_json)) as TabHistoryEntry[];
  } catch {
    history = [{ route, title: String(row.title), address: `yt://${route.section}` }];
  }
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    title: String(row.title),
    route,
    history,
    historyIndex: Number(row.history_index ?? 0),
    isActive: Number(row.is_active ?? 0) === 1,
    sortOrder: Number(row.sort_order ?? 0),
    updatedAt: String(row.updated_at),
  };
}

export function getAppSettings(): AppSettings {
  const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
  const settings: AppSettings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (row.key === 'theme' && (row.value === 'dark' || row.value === 'light')) {
      settings.theme = row.value;
    } else if (row.key === 'defaultSection') {
      settings.defaultSection = row.value as WorkspaceSection;
    } else if (row.key === 'density' && (row.value === 'comfortable' || row.value === 'compact')) {
      settings.density = row.value;
    } else if (row.key === 'openExternalInNewTab') {
      settings.openExternalInNewTab = row.value === 'true';
    }
  }
  return settings;
}

export function saveAppSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getAppSettings();
  const next: AppSettings = {
    theme: partial.theme ?? current.theme,
    defaultSection: partial.defaultSection ?? current.defaultSection,
    density: partial.density ?? current.density,
    openExternalInNewTab: partial.openExternalInNewTab ?? current.openExternalInNewTab,
  };
  const upsert = db.prepare(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );
  const tx = db.transaction(() => {
    upsert.run('theme', next.theme);
    upsert.run('defaultSection', next.defaultSection);
    upsert.run('density', next.density);
    upsert.run('openExternalInNewTab', String(next.openExternalInNewTab));
  });
  tx();
  return next;
}

export function getActiveAccountId(): string | null {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'activeAccountId'").get() as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function setActiveAccountId(accountId: string | null): void {
  if (!accountId) {
    db.prepare("DELETE FROM app_settings WHERE key = 'activeAccountId'").run();
    return;
  }
  db.prepare(
    "INSERT INTO app_settings (key, value) VALUES ('activeAccountId', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(accountId);
  db.prepare('UPDATE accounts SET last_accessed_at = ? WHERE id = ?').run(new Date().toISOString(), accountId);
}

export function listAccounts(): Account[] {
  const rows = db.prepare('SELECT * FROM accounts ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;
  return rows.map(mapAccountRow);
}

export function getAccountById(id: string): Account | null {
  const row = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row ? mapAccountRow(row) : null;
}

export function logActivity(accountId: string, action: string, detail: string): void {
  db.prepare('INSERT INTO activity_log (id, account_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(
    crypto.randomUUID(),
    accountId,
    action,
    detail,
    new Date().toISOString(),
  );
  // Keep recent 100 entries
  db.prepare(
    'DELETE FROM activity_log WHERE id NOT IN (SELECT id FROM activity_log ORDER BY created_at DESC LIMIT 100)',
  ).run();
}

export function listActivity(limit = 20): ActivityItem[] {
  const rows = db
    .prepare(
      `SELECT a.id, a.account_id, a.action, a.detail, a.created_at,
              COALESCE(NULLIF(acc.local_label, ''), acc.display_name, 'Workspace') as account_name
       FROM activity_log a
       LEFT JOIN accounts acc ON acc.id = a.account_id
       ORDER BY a.created_at DESC
       LIMIT ?`,
    )
    .all(limit) as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    id: String(row.id),
    accountId: String(row.account_id),
    accountName: String(row.account_name ?? 'Workspace'),
    action: String(row.action),
    detail: String(row.detail),
    createdAt: String(row.created_at),
  }));
}

export function ensureDefaultTabForAccount(accountId: string, defaultSection: WorkspaceSection = 'home'): WorkspaceTab[] {
  const existing = listTabsForAccount(accountId);
  if (existing.length > 0) return existing;

  const now = new Date().toISOString();
  const route: WorkspaceRoute = { section: defaultSection };
  const title = defaultSection === 'home' ? 'Home' : defaultSection.charAt(0).toUpperCase() + defaultSection.slice(1);
  const history: TabHistoryEntry[] = [{ route, title, address: `yt://${defaultSection}` }];
  const tabId = crypto.randomUUID();

  db.prepare(
    `INSERT INTO account_tabs (id, account_id, title, route_json, history_json, history_index, is_active, sort_order, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, 1, 0, ?)`,
  ).run(tabId, accountId, title, JSON.stringify(route), JSON.stringify(history), now);

  return listTabsForAccount(accountId);
}

export function upsertGoogleAccount(input: {
  googleSub: string;
  displayName: string;
  email: string;
  avatarUrl: string;
  channelId?: string;
  channelTitle?: string;
  channelHandle?: string;
  channelDescription?: string;
  channelThumbnail?: string;
  subscriberCount?: number;
  videoCount?: number;
  viewCount?: number;
  uploadsPlaylistId?: string;
  isPreview?: boolean;
}): Account {
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT * FROM accounts WHERE google_sub = ?')
    .get(input.googleSub) as Record<string, unknown> | undefined;

  if (existing) {
    const id = String(existing.id);
    db.prepare(
      `UPDATE accounts SET
        display_name = ?,
        email = ?,
        avatar_url = ?,
        channel_id = ?,
        channel_title = ?,
        channel_handle = ?,
        channel_description = ?,
        channel_thumbnail = ?,
        subscriber_count = ?,
        video_count = ?,
        view_count = ?,
        uploads_playlist_id = ?,
        is_preview = ?,
        updated_at = ?,
        last_accessed_at = ?
       WHERE id = ?`,
    ).run(
      input.displayName,
      input.email,
      input.avatarUrl,
      input.channelId ?? String(existing.channel_id ?? ''),
      input.channelTitle ?? String(existing.channel_title ?? ''),
      input.channelHandle ?? String(existing.channel_handle ?? ''),
      input.channelDescription ?? String(existing.channel_description ?? ''),
      input.channelThumbnail ?? String(existing.channel_thumbnail ?? ''),
      input.subscriberCount ?? Number(existing.subscriber_count ?? 0),
      input.videoCount ?? Number(existing.video_count ?? 0),
      input.viewCount ?? Number(existing.view_count ?? 0),
      input.uploadsPlaylistId ?? String(existing.uploads_playlist_id ?? ''),
      input.isPreview ? 1 : 0,
      now,
      now,
      id,
    );
    logActivity(id, 'Account Connected', `Refreshed Google session for ${input.displayName}`);
    ensureDefaultTabForAccount(id, getAppSettings().defaultSection);
    setActiveAccountId(id);
    return getAccountById(id)!;
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO accounts (
      id, google_sub, display_name, local_label, email, avatar_url,
      channel_id, channel_title, channel_handle, channel_description, channel_thumbnail,
      subscriber_count, video_count, view_count, uploads_playlist_id,
      is_preview, created_at, updated_at, last_accessed_at
    ) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.googleSub,
    input.displayName,
    input.email,
    input.avatarUrl,
    input.channelId ?? '',
    input.channelTitle ?? '',
    input.channelHandle ?? '',
    input.channelDescription ?? '',
    input.channelThumbnail ?? '',
    input.subscriberCount ?? 0,
    input.videoCount ?? 0,
    input.viewCount ?? 0,
    input.uploadsPlaylistId ?? '',
    input.isPreview ? 1 : 0,
    now,
    now,
    now,
  );

  ensureDefaultTabForAccount(id, getAppSettings().defaultSection);
  setActiveAccountId(id);
  logActivity(id, 'Account Added', `Connected ${input.displayName}${input.channelTitle ? ` (${input.channelTitle})` : ''}`);
  return getAccountById(id)!;
}

export function updateAccountLabel(id: string, localLabel: string): Account | null {
  const existing = getAccountById(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare('UPDATE accounts SET local_label = ?, updated_at = ? WHERE id = ?').run(localLabel.trim(), now, id);
  logActivity(id, 'Account Renamed', localLabel.trim() ? `Renamed locally to "${localLabel.trim()}"` : 'Cleared custom local name');
  return getAccountById(id);
}

export function removeAccount(id: string): boolean {
  const existing = getAccountById(id);
  if (!existing) return false;
  db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
  logActivity(id, 'Account Removed', `Removed ${existing.localLabel || existing.displayName}`);
  const activeId = getActiveAccountId();
  if (activeId === id) {
    const remaining = listAccounts();
    setActiveAccountId(remaining[0]?.id ?? null);
  }
  return true;
}

export function listTabsForAccount(accountId: string): WorkspaceTab[] {
  const rows = db
    .prepare('SELECT * FROM account_tabs WHERE account_id = ? ORDER BY sort_order ASC, updated_at ASC')
    .all(accountId) as Array<Record<string, unknown>>;
  return rows.map(mapTabRow);
}

export function replaceTabsForAccount(accountId: string, tabs: WorkspaceTab[]): WorkspaceTab[] {
  const account = getAccountById(accountId);
  if (!account) return [];
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM account_tabs WHERE account_id = ?').run(accountId);
    const insert = db.prepare(
      `INSERT INTO account_tabs (id, account_id, title, route_json, history_json, history_index, is_active, sort_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    tabs.forEach((tab, index) => {
      insert.run(
        tab.id,
        accountId,
        tab.title,
        JSON.stringify(tab.route),
        JSON.stringify(tab.history),
        tab.historyIndex,
        tab.isActive ? 1 : 0,
        index,
        tab.updatedAt || now,
      );
    });
  });
  tx();
  return listTabsForAccount(accountId);
}

export function listSavedVideos(accountId: string): SavedVideo[] {
  const rows = db
    .prepare('SELECT * FROM saved_videos WHERE account_id = ? ORDER BY updated_at DESC')
    .all(accountId) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: String(row.id),
    accountId: String(row.account_id),
    videoId: String(row.video_id),
    url: String(row.url),
    title: String(row.title),
    channelTitle: String(row.channel_title ?? ''),
    thumbnailUrl: String(row.thumbnail_url ?? ''),
    folder: String(row.folder ?? 'Research'),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }));
}

export function saveVideoForAccount(input: {
  accountId: string;
  videoId: string;
  url: string;
  title: string;
  channelTitle?: string;
  thumbnailUrl?: string;
  folder?: string;
  notes?: string;
}): SavedVideo {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO saved_videos (id, account_id, video_id, url, title, channel_title, thumbnail_url, folder, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.accountId,
    input.videoId,
    input.url,
    input.title,
    input.channelTitle ?? '',
    input.thumbnailUrl ?? `https://i.ytimg.com/vi/${input.videoId}/hqdefault.jpg`,
    input.folder?.trim() || 'Research',
    input.notes ?? '',
    now,
    now,
  );
  logActivity(input.accountId, 'Saved Video', input.title);
  const row = db.prepare('SELECT * FROM saved_videos WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    videoId: String(row.video_id),
    url: String(row.url),
    title: String(row.title),
    channelTitle: String(row.channel_title ?? ''),
    thumbnailUrl: String(row.thumbnail_url ?? ''),
    folder: String(row.folder ?? 'Research'),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function updateSavedVideo(
  id: string,
  accountId: string,
  patch: { folder?: string; notes?: string; title?: string },
): SavedVideo | null {
  const existing = db
    .prepare('SELECT * FROM saved_videos WHERE id = ? AND account_id = ?')
    .get(id, accountId) as Record<string, unknown> | undefined;
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE saved_videos SET folder = ?, notes = ?, title = ?, updated_at = ? WHERE id = ? AND account_id = ?`,
  ).run(
    patch.folder !== undefined ? patch.folder.trim() || 'Research' : String(existing.folder),
    patch.notes !== undefined ? patch.notes : String(existing.notes),
    patch.title !== undefined ? patch.title.trim() || String(existing.title) : String(existing.title),
    now,
    id,
    accountId,
  );
  const row = db.prepare('SELECT * FROM saved_videos WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    videoId: String(row.video_id),
    url: String(row.url),
    title: String(row.title),
    channelTitle: String(row.channel_title ?? ''),
    thumbnailUrl: String(row.thumbnail_url ?? ''),
    folder: String(row.folder ?? 'Research'),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function deleteSavedVideo(id: string, accountId: string): boolean {
  const info = db.prepare('DELETE FROM saved_videos WHERE id = ? AND account_id = ?').run(id, accountId);
  return info.changes > 0;
}

export function listCommentDrafts(accountId: string): CommentDraft[] {
  const rows = db
    .prepare('SELECT * FROM comment_drafts WHERE account_id = ? ORDER BY updated_at DESC')
    .all(accountId) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: String(row.id),
    accountId: String(row.account_id),
    videoId: String(row.video_id ?? ''),
    videoTitle: String(row.video_title ?? ''),
    videoUrl: String(row.video_url ?? ''),
    category: String(row.category ?? 'General'),
    content: String(row.content),
    status: (String(row.status) as CommentDraftStatus) || 'draft',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }));
}

export function createCommentDraft(input: {
  accountId: string;
  videoId?: string;
  videoTitle?: string;
  videoUrl?: string;
  category?: string;
  content: string;
  status?: CommentDraftStatus;
}): CommentDraft {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO comment_drafts (id, account_id, video_id, video_title, video_url, category, content, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.accountId,
    input.videoId ?? '',
    input.videoTitle ?? '',
    input.videoUrl ?? '',
    input.category?.trim() || 'General',
    input.content.trim(),
    input.status ?? 'draft',
    now,
    now,
  );
  logActivity(input.accountId, 'Comment Draft Saved', input.videoTitle || 'Custom comment draft');
  const row = db.prepare('SELECT * FROM comment_drafts WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    videoId: String(row.video_id ?? ''),
    videoTitle: String(row.video_title ?? ''),
    videoUrl: String(row.video_url ?? ''),
    category: String(row.category ?? 'General'),
    content: String(row.content),
    status: (String(row.status) as CommentDraftStatus) || 'draft',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function updateCommentDraft(
  id: string,
  accountId: string,
  patch: { content?: string; category?: string; status?: CommentDraftStatus; videoTitle?: string; videoUrl?: string },
): CommentDraft | null {
  const existing = db
    .prepare('SELECT * FROM comment_drafts WHERE id = ? AND account_id = ?')
    .get(id, accountId) as Record<string, unknown> | undefined;
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE comment_drafts SET content = ?, category = ?, status = ?, video_title = ?, video_url = ?, updated_at = ? WHERE id = ? AND account_id = ?`,
  ).run(
    patch.content !== undefined ? patch.content.trim() : String(existing.content),
    patch.category !== undefined ? patch.category.trim() || 'General' : String(existing.category),
    patch.status !== undefined ? patch.status : String(existing.status),
    patch.videoTitle !== undefined ? patch.videoTitle : String(existing.video_title),
    patch.videoUrl !== undefined ? patch.videoUrl : String(existing.video_url),
    now,
    id,
    accountId,
  );
  const row = db.prepare('SELECT * FROM comment_drafts WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    videoId: String(row.video_id ?? ''),
    videoTitle: String(row.video_title ?? ''),
    videoUrl: String(row.video_url ?? ''),
    category: String(row.category ?? 'General'),
    content: String(row.content),
    status: (String(row.status) as CommentDraftStatus) || 'draft',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function deleteCommentDraft(id: string, accountId: string): boolean {
  const info = db.prepare('DELETE FROM comment_drafts WHERE id = ? AND account_id = ?').run(id, accountId);
  return info.changes > 0;
}

export function listWatchHistory(accountId: string, limit = 50): WatchHistoryItem[] {
  const rows = db
    .prepare('SELECT * FROM watch_history WHERE account_id = ? ORDER BY visited_at DESC LIMIT ?')
    .all(accountId, limit) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: String(row.id),
    accountId: String(row.account_id),
    itemType: String(row.item_type) as WatchHistoryItem['itemType'],
    itemId: String(row.item_id),
    title: String(row.title),
    subtitle: String(row.subtitle ?? ''),
    thumbnailUrl: String(row.thumbnail_url ?? ''),
    url: String(row.url ?? ''),
    visitedAt: String(row.visited_at),
  }));
}

export function recordWatchHistory(input: {
  accountId: string;
  itemType: WatchHistoryItem['itemType'];
  itemId: string;
  title: string;
  subtitle?: string;
  thumbnailUrl?: string;
  url?: string;
}): WatchHistoryItem {
  const now = new Date().toISOString();
  // Deduplicate immediate consecutive entry of same item
  const latest = db
    .prepare('SELECT * FROM watch_history WHERE account_id = ? ORDER BY visited_at DESC LIMIT 1')
    .get(input.accountId) as Record<string, unknown> | undefined;

  if (latest && String(latest.item_type) === input.itemType && String(latest.item_id) === input.itemId) {
    db.prepare('UPDATE watch_history SET visited_at = ?, title = ?, subtitle = ? WHERE id = ?').run(
      now,
      input.title,
      input.subtitle ?? String(latest.subtitle ?? ''),
      String(latest.id),
    );
    const updated = db.prepare('SELECT * FROM watch_history WHERE id = ?').get(String(latest.id)) as Record<string, unknown>;
    return {
      id: String(updated.id),
      accountId: String(updated.account_id),
      itemType: String(updated.item_type) as WatchHistoryItem['itemType'],
      itemId: String(updated.item_id),
      title: String(updated.title),
      subtitle: String(updated.subtitle ?? ''),
      thumbnailUrl: String(updated.thumbnail_url ?? ''),
      url: String(updated.url ?? ''),
      visitedAt: String(updated.visited_at),
    };
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO watch_history (id, account_id, item_type, item_id, title, subtitle, thumbnail_url, url, visited_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.accountId,
    input.itemType,
    input.itemId,
    input.title,
    input.subtitle ?? '',
    input.thumbnailUrl ?? '',
    input.url ?? '',
    now,
  );
  const row = db.prepare('SELECT * FROM watch_history WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    itemType: String(row.item_type) as WatchHistoryItem['itemType'],
    itemId: String(row.item_id),
    title: String(row.title),
    subtitle: String(row.subtitle ?? ''),
    thumbnailUrl: String(row.thumbnail_url ?? ''),
    url: String(row.url ?? ''),
    visitedAt: String(row.visited_at),
  };
}

export function clearWatchHistory(accountId: string): void {
  db.prepare('DELETE FROM watch_history WHERE account_id = ?').run(accountId);
  logActivity(accountId, 'History Cleared', 'Cleared workspace browsing history');
}

export function seedPreviewWorkspace(): Account[] {
  const existing = listAccounts();
  if (existing.length > 0) return existing;

  const acc1 = upsertGoogleAccount({
    googleSub: 'preview-creator-one',
    displayName: 'Marcus Vance',
    email: 'marcus.preview@example.local',
    avatarUrl: '/src/assets/images/avatar_creator_one_1795881412889.jpg',
    channelId: 'UC_PREVIEW_TECH_LAB',
    channelTitle: 'Vance Tech Lab',
    channelHandle: '@vancetechlab',
    channelDescription:
      'Local preview workspace for testing multi-account YouTube workflows, video notes, and comment drafting. Connect a real Google account to fetch live YouTube Data API feeds.',
    channelThumbnail: '/src/assets/images/avatar_creator_one_1795881412889.jpg',
    subscriberCount: 48200,
    videoCount: 134,
    viewCount: 3420800,
    uploadsPlaylistId: '',
    isPreview: true,
  });

  const acc2 = upsertGoogleAccount({
    googleSub: 'preview-creator-two',
    displayName: 'Elena Rostova',
    email: 'elena.preview@example.local',
    avatarUrl: '/src/assets/images/avatar_creator_two_1795881413268.jpg',
    channelId: 'UC_PREVIEW_FILM_STUDIO',
    channelTitle: 'Rostova Cinema Craft',
    channelHandle: '@rostovacinema',
    channelDescription:
      'Second preview account demonstrating isolated tabs, saved videos, and comment drafts per Google profile.',
    channelThumbnail: '/src/assets/images/avatar_creator_two_1795881413268.jpg',
    subscriberCount: 19650,
    videoCount: 62,
    viewCount: 1185400,
    uploadsPlaylistId: '',
    isPreview: true,
  });

  saveVideoForAccount({
    accountId: acc1.id,
    videoId: 'M7lc1UVf-VE',
    url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    title: 'YouTube Developers Live: Embedded Player Architecture',
    channelTitle: 'Google for Developers',
    folder: 'Research',
    notes: 'Reference video for IFrame Player API integration and event hooks.',
  });

  createCommentDraft({
    accountId: acc1.id,
    videoId: 'M7lc1UVf-VE',
    videoTitle: 'YouTube Developers Live: Embedded Player Architecture',
    videoUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    category: 'Feedback',
    content: 'Clean breakdown of the player state events at 04:20 — helpful reference for multi-tab workspace playback.',
    status: 'ready',
  });

  saveVideoForAccount({
    accountId: acc2.id,
    videoId: 'aqz-KE-bpKQ',
    url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K — Open Movie Reference',
    channelTitle: 'Blender Foundation',
    folder: 'Inspiration',
    notes: 'Color grading & pacing benchmark for studio intro sequence.',
  });

  createCommentDraft({
    accountId: acc2.id,
    videoId: 'aqz-KE-bpKQ',
    videoTitle: 'Big Buck Bunny 60fps 4K — Open Movie Reference',
    videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    category: 'Pinned Reply',
    content: 'The 60fps motion clarity in the forest tracking shots still holds up remarkably well.',
    status: 'draft',
  });

  recordWatchHistory({
    accountId: acc1.id,
    itemType: 'video',
    itemId: 'M7lc1UVf-VE',
    title: 'YouTube Developers Live: Embedded Player Architecture',
    subtitle: 'Google for Developers',
    thumbnailUrl: 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
  });

  // Make Account 1 active by default after seeding
  setActiveAccountId(acc1.id);
  return listAccounts();
}

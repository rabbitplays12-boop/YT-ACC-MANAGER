import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolClient } from 'pg';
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

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultSection: 'home',
  density: 'comfortable',
  openExternalInNewTab: true,
};

const LOCAL_STORE_PATH = path.resolve(
  process.cwd(),
  process.env.LOCAL_STORE_PATH || path.join('data', 'yt-control-center-store.json'),
);

function getPostgresUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ''
  ).trim();
}

export function getStorageLabel(): string {
  const pgUrl = getPostgresUrl();
  if (pgUrl) {
    try {
      const parsed = new URL(pgUrl);
      return `PostgreSQL (${parsed.hostname})`;
    } catch {
      return 'PostgreSQL (DATABASE_URL configured)';
    }
  }
  if (process.env.VERCEL) {
    return 'PostgreSQL not configured (set DATABASE_URL in Vercel Environment Variables)';
  }
  return `Local Dev Store (${LOCAL_STORE_PATH})`;
}

// ---------- PostgreSQL Backend (Neon / Supabase / Vercel Postgres) ----------

const globalForDb = globalThis as typeof globalThis & {
  __ytPgPool?: Pool;
  __ytPgSchemaReady?: Promise<void>;
  __ytLocalWriteQueue?: Promise<void>;
};

function getPool(): Pool {
  const connectionString = getPostgresUrl();
  if (!connectionString) {
    const err = new Error(
      'Database not configured. Connect a free-tier PostgreSQL database (such as Neon or Supabase) and set DATABASE_URL in Vercel Environment Variables.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  if (!globalForDb.__ytPgPool) {
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    globalForDb.__ytPgPool = new Pool({
      connectionString,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: process.env.VERCEL ? 3 : 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForDb.__ytPgPool;
}

async function ensurePgSchema(): Promise<Pool> {
  const pool = getPool();
  if (!globalForDb.__ytPgSchemaReady) {
    globalForDb.__ytPgSchemaReady = (async () => {
      await pool.query(`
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
          subscriber_count BIGINT NOT NULL DEFAULT 0,
          video_count BIGINT NOT NULL DEFAULT 0,
          view_count BIGINT NOT NULL DEFAULT 0,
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
    })().catch((err) => {
      globalForDb.__ytPgSchemaReady = undefined;
      throw err;
    });
  }
  await globalForDb.__ytPgSchemaReady;
  return pool;
}

function usePostgres(): boolean {
  if (getPostgresUrl()) return true;
  if (process.env.VERCEL) {
    // On Vercel, force Postgres check so missing DATABASE_URL fails loudly with 503 instead of ephemeral /tmp writes
    getPool();
  }
  return false;
}

// ---------- Local JSON Store Fallback (Non-Vercel Local Dev Only) ----------

interface LocalStoreData {
  accounts: Array<Record<string, unknown>>;
  account_tabs: Array<Record<string, unknown>>;
  watch_history: Array<Record<string, unknown>>;
  saved_videos: Array<Record<string, unknown>>;
  comment_drafts: Array<Record<string, unknown>>;
  activity_log: Array<Record<string, unknown>>;
  app_settings: Array<{ key: string; value: string }>;
}

const EMPTY_LOCAL_STORE: LocalStoreData = {
  accounts: [],
  account_tabs: [],
  watch_history: [],
  saved_videos: [],
  comment_drafts: [],
  activity_log: [],
  app_settings: [],
};

function readLocalStore(): LocalStoreData {
  try {
    if (!fs.existsSync(LOCAL_STORE_PATH)) {
      return structuredClone(EMPTY_LOCAL_STORE);
    }
    const raw = fs.readFileSync(LOCAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    return {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      account_tabs: Array.isArray(parsed.account_tabs) ? parsed.account_tabs : [],
      watch_history: Array.isArray(parsed.watch_history) ? parsed.watch_history : [],
      saved_videos: Array.isArray(parsed.saved_videos) ? parsed.saved_videos : [],
      comment_drafts: Array.isArray(parsed.comment_drafts) ? parsed.comment_drafts : [],
      activity_log: Array.isArray(parsed.activity_log) ? parsed.activity_log : [],
      app_settings: Array.isArray(parsed.app_settings) ? parsed.app_settings : [],
    };
  } catch {
    return structuredClone(EMPTY_LOCAL_STORE);
  }
}

async function mutateLocalStore<T>(fn: (store: LocalStoreData) => T): Promise<T> {
  const prev = globalForDb.__ytLocalWriteQueue ?? Promise.resolve();
  let result!: T;
  const next = prev.then(() => {
    const store = readLocalStore();
    result = fn(store);
    fs.mkdirSync(path.dirname(LOCAL_STORE_PATH), { recursive: true });
    const tmpPath = `${LOCAL_STORE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, LOCAL_STORE_PATH);
  });
  globalForDb.__ytLocalWriteQueue = next.catch(() => {});
  await next;
  return result;
}

// ---------- Row Mappers ----------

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

function mapSavedVideoRow(row: Record<string, unknown>): SavedVideo {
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

function mapDraftRow(row: Record<string, unknown>): CommentDraft {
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

function mapHistoryRow(row: Record<string, unknown>): WatchHistoryItem {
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

function parseSettingsRows(rows: Array<{ key: string; value: string }>): AppSettings {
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

// ---------- Repository API ----------

export async function getAppSettings(): Promise<AppSettings> {
  if (!usePostgres()) {
    return parseSettingsRows(readLocalStore().app_settings);
  }
  const pool = await ensurePgSchema();
  const res = await pool.query<{ key: string; value: string }>('SELECT key, value FROM app_settings');
  return parseSettingsRows(res.rows);
}

export async function saveAppSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getAppSettings();
  const next: AppSettings = {
    theme: partial.theme ?? current.theme,
    defaultSection: partial.defaultSection ?? current.defaultSection,
    density: partial.density ?? current.density,
    openExternalInNewTab: partial.openExternalInNewTab ?? current.openExternalInNewTab,
  };

  if (!usePostgres()) {
    return mutateLocalStore((store) => {
      const pairs: Array<[string, string]> = [
        ['theme', next.theme],
        ['defaultSection', next.defaultSection],
        ['density', next.density],
        ['openExternalInNewTab', String(next.openExternalInNewTab)],
      ];
      for (const [k, v] of pairs) {
        const existing = store.app_settings.find((r) => r.key === k);
        if (existing) existing.value = v;
        else store.app_settings.push({ key: k, value: v });
      }
      return next;
    });
  }

  const pool = await ensurePgSchema();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const pairs: Array<[string, string]> = [
      ['theme', next.theme],
      ['defaultSection', next.defaultSection],
      ['density', next.density],
      ['openExternalInNewTab', String(next.openExternalInNewTab)],
    ];
    for (const [key, value] of pairs) {
      await client.query(
        'INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
        [key, value],
      );
    }
    await client.query('COMMIT');
    return next;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getActiveAccountId(): Promise<string | null> {
  if (!usePostgres()) {
    const row = readLocalStore().app_settings.find((r) => r.key === 'activeAccountId');
    return row?.value ?? null;
  }
  const pool = await ensurePgSchema();
  const res = await pool.query<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = 'activeAccountId'",
  );
  return res.rows[0]?.value ?? null;
}

export async function setActiveAccountId(accountId: string | null): Promise<void> {
  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      if (!accountId) {
        store.app_settings = store.app_settings.filter((r) => r.key !== 'activeAccountId');
        return;
      }
      const existing = store.app_settings.find((r) => r.key === 'activeAccountId');
      if (existing) existing.value = accountId;
      else store.app_settings.push({ key: 'activeAccountId', value: accountId });
      const acc = store.accounts.find((a) => String(a.id) === accountId);
      if (acc) acc.last_accessed_at = new Date().toISOString();
    });
    return;
  }

  const pool = await ensurePgSchema();
  if (!accountId) {
    await pool.query("DELETE FROM app_settings WHERE key = 'activeAccountId'");
    return;
  }
  await pool.query(
    "INSERT INTO app_settings (key, value) VALUES ('activeAccountId', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [accountId],
  );
  await pool.query('UPDATE accounts SET last_accessed_at = $1 WHERE id = $2', [
    new Date().toISOString(),
    accountId,
  ]);
}

export async function listAccounts(): Promise<Account[]> {
  if (!usePostgres()) {
    const rows = [...readLocalStore().accounts].sort((a, b) =>
      String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')),
    );
    return rows.map(mapAccountRow);
  }
  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>('SELECT * FROM accounts ORDER BY created_at ASC');
  return res.rows.map(mapAccountRow);
}

export async function getAccountById(id: string): Promise<Account | null> {
  if (!usePostgres()) {
    const row = readLocalStore().accounts.find((a) => String(a.id) === id);
    return row ? mapAccountRow(row) : null;
  }
  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>('SELECT * FROM accounts WHERE id = $1', [id]);
  return res.rows[0] ? mapAccountRow(res.rows[0]) : null;
}

export async function logActivity(accountId: string, action: string, detail: string): Promise<void> {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      store.activity_log.unshift({
        id,
        account_id: accountId,
        action,
        detail,
        created_at: createdAt,
      });
      store.activity_log.sort((a, b) =>
        String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')),
      );
      store.activity_log = store.activity_log.slice(0, 100);
    });
    return;
  }

  const pool = await ensurePgSchema();
  await pool.query(
    'INSERT INTO activity_log (id, account_id, action, detail, created_at) VALUES ($1, $2, $3, $4, $5)',
    [id, accountId, action, detail, createdAt],
  );
  await pool.query(
    'DELETE FROM activity_log WHERE id NOT IN (SELECT id FROM activity_log ORDER BY created_at DESC LIMIT 100)',
  );
}

export async function listActivity(limit = 20): Promise<ActivityItem[]> {
  if (!usePostgres()) {
    const store = readLocalStore();
    const accMap = new Map(store.accounts.map((a) => [String(a.id), a]));
    return [...store.activity_log]
      .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
      .slice(0, limit)
      .map((row) => {
        const acc = accMap.get(String(row.account_id));
        const accName =
          (acc && String(acc.local_label ?? '').trim()) ||
          (acc && String(acc.display_name ?? '').trim()) ||
          'Workspace';
        return {
          id: String(row.id),
          accountId: String(row.account_id),
          accountName: accName,
          action: String(row.action),
          detail: String(row.detail),
          createdAt: String(row.created_at),
        };
      });
  }

  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>(
    `SELECT a.id, a.account_id, a.action, a.detail, a.created_at,
            COALESCE(NULLIF(acc.local_label, ''), acc.display_name, 'Workspace') AS account_name
     FROM activity_log a
     LEFT JOIN accounts acc ON acc.id = a.account_id
     ORDER BY a.created_at DESC
     LIMIT $1`,
    [limit],
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    accountId: String(row.account_id),
    accountName: String(row.account_name ?? 'Workspace'),
    action: String(row.action),
    detail: String(row.detail),
    createdAt: String(row.created_at),
  }));
}

export async function listTabsForAccount(accountId: string): Promise<WorkspaceTab[]> {
  if (!usePostgres()) {
    const rows = readLocalStore()
      .account_tabs.filter((t) => String(t.account_id) === accountId)
      .sort(
        (a, b) =>
          Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) ||
          String(a.updated_at ?? '').localeCompare(String(b.updated_at ?? '')),
      );
    return rows.map(mapTabRow);
  }
  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>(
    'SELECT * FROM account_tabs WHERE account_id = $1 ORDER BY sort_order ASC, updated_at ASC',
    [accountId],
  );
  return res.rows.map(mapTabRow);
}

export async function ensureDefaultTabForAccount(
  accountId: string,
  defaultSection: WorkspaceSection = 'home',
): Promise<WorkspaceTab[]> {
  const existing = await listTabsForAccount(accountId);
  if (existing.length > 0) return existing;

  const now = new Date().toISOString();
  const route: WorkspaceRoute = { section: defaultSection };
  const title =
    defaultSection === 'home' ? 'Home' : defaultSection.charAt(0).toUpperCase() + defaultSection.slice(1);
  const history: TabHistoryEntry[] = [{ route, title, address: `yt://${defaultSection}` }];
  const tabId = crypto.randomUUID();

  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      store.account_tabs.push({
        id: tabId,
        account_id: accountId,
        title,
        route_json: JSON.stringify(route),
        history_json: JSON.stringify(history),
        history_index: 0,
        is_active: 1,
        sort_order: 0,
        updated_at: now,
      });
    });
    return listTabsForAccount(accountId);
  }

  const pool = await ensurePgSchema();
  await pool.query(
    `INSERT INTO account_tabs (id, account_id, title, route_json, history_json, history_index, is_active, sort_order, updated_at)
     VALUES ($1, $2, $3, $4, $5, 0, 1, 0, $6)`,
    [tabId, accountId, title, JSON.stringify(route), JSON.stringify(history), now],
  );
  return listTabsForAccount(accountId);
}

export async function upsertGoogleAccount(input: {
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
}): Promise<Account> {
  const now = new Date().toISOString();

  if (!usePostgres()) {
    let targetId = '';
    let isUpdate = false;

    await mutateLocalStore((store) => {
      const existing = store.accounts.find((a) => String(a.google_sub) === input.googleSub);
      if (existing) {
        isUpdate = true;
        targetId = String(existing.id);
        existing.display_name = input.displayName;
        existing.email = input.email;
        existing.avatar_url = input.avatarUrl;
        existing.channel_id = input.channelId ?? String(existing.channel_id ?? '');
        existing.channel_title = input.channelTitle ?? String(existing.channel_title ?? '');
        existing.channel_handle = input.channelHandle ?? String(existing.channel_handle ?? '');
        existing.channel_description = input.channelDescription ?? String(existing.channel_description ?? '');
        existing.channel_thumbnail = input.channelThumbnail ?? String(existing.channel_thumbnail ?? '');
        existing.subscriber_count = input.subscriberCount ?? Number(existing.subscriber_count ?? 0);
        existing.video_count = input.videoCount ?? Number(existing.video_count ?? 0);
        existing.view_count = input.viewCount ?? Number(existing.view_count ?? 0);
        existing.uploads_playlist_id = input.uploadsPlaylistId ?? String(existing.uploads_playlist_id ?? '');
        existing.is_preview = input.isPreview ? 1 : 0;
        existing.updated_at = now;
        existing.last_accessed_at = now;
      } else {
        targetId = crypto.randomUUID();
        store.accounts.push({
          id: targetId,
          google_sub: input.googleSub,
          display_name: input.displayName,
          local_label: '',
          email: input.email,
          avatar_url: input.avatarUrl,
          channel_id: input.channelId ?? '',
          channel_title: input.channelTitle ?? '',
          channel_handle: input.channelHandle ?? '',
          channel_description: input.channelDescription ?? '',
          channel_thumbnail: input.channelThumbnail ?? '',
          subscriber_count: input.subscriberCount ?? 0,
          video_count: input.videoCount ?? 0,
          view_count: input.viewCount ?? 0,
          uploads_playlist_id: input.uploadsPlaylistId ?? '',
          is_preview: input.isPreview ? 1 : 0,
          created_at: now,
          updated_at: now,
          last_accessed_at: now,
        });
      }
    });

    const settings = await getAppSettings();
    await ensureDefaultTabForAccount(targetId, settings.defaultSection);
    await setActiveAccountId(targetId);
    await logActivity(
      targetId,
      isUpdate ? 'Account Connected' : 'Account Added',
      isUpdate
        ? `Refreshed Google session for ${input.displayName}`
        : `Connected ${input.displayName}${input.channelTitle ? ` (${input.channelTitle})` : ''}`,
    );
    return (await getAccountById(targetId))!;
  }

  const pool = await ensurePgSchema();
  const existingRes = await pool.query<Record<string, unknown>>(
    'SELECT * FROM accounts WHERE google_sub = $1',
    [input.googleSub],
  );
  const existing = existingRes.rows[0];

  if (existing) {
    const id = String(existing.id);
    await pool.query(
      `UPDATE accounts SET
        display_name = $1,
        email = $2,
        avatar_url = $3,
        channel_id = $4,
        channel_title = $5,
        channel_handle = $6,
        channel_description = $7,
        channel_thumbnail = $8,
        subscriber_count = $9,
        video_count = $10,
        view_count = $11,
        uploads_playlist_id = $12,
        is_preview = $13,
        updated_at = $14,
        last_accessed_at = $15
       WHERE id = $16`,
      [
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
      ],
    );
    await logActivity(id, 'Account Connected', `Refreshed Google session for ${input.displayName}`);
    await ensureDefaultTabForAccount(id, (await getAppSettings()).defaultSection);
    await setActiveAccountId(id);
    return (await getAccountById(id))!;
  }

  const id = crypto.randomUUID();
  await pool.query(
    `INSERT INTO accounts (
      id, google_sub, display_name, local_label, email, avatar_url,
      channel_id, channel_title, channel_handle, channel_description, channel_thumbnail,
      subscriber_count, video_count, view_count, uploads_playlist_id,
      is_preview, created_at, updated_at, last_accessed_at
    ) VALUES ($1, $2, $3, '', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
    [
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
    ],
  );

  await ensureDefaultTabForAccount(id, (await getAppSettings()).defaultSection);
  await setActiveAccountId(id);
  await logActivity(
    id,
    'Account Added',
    `Connected ${input.displayName}${input.channelTitle ? ` (${input.channelTitle})` : ''}`,
  );
  return (await getAccountById(id))!;
}

export async function updateAccountLabel(id: string, localLabel: string): Promise<Account | null> {
  const existing = await getAccountById(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const trimmed = localLabel.trim();

  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      const row = store.accounts.find((a) => String(a.id) === id);
      if (row) {
        row.local_label = trimmed;
        row.updated_at = now;
      }
    });
    await logActivity(
      id,
      'Account Renamed',
      trimmed ? `Renamed locally to "${trimmed}"` : 'Cleared custom local name',
    );
    return getAccountById(id);
  }

  const pool = await ensurePgSchema();
  await pool.query('UPDATE accounts SET local_label = $1, updated_at = $2 WHERE id = $3', [
    trimmed,
    now,
    id,
  ]);
  await logActivity(
    id,
    'Account Renamed',
    trimmed ? `Renamed locally to "${trimmed}"` : 'Cleared custom local name',
  );
  return getAccountById(id);
}

export async function removeAccount(id: string): Promise<boolean> {
  const existing = await getAccountById(id);
  if (!existing) return false;

  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      store.accounts = store.accounts.filter((a) => String(a.id) !== id);
      store.account_tabs = store.account_tabs.filter((t) => String(t.account_id) !== id);
      store.watch_history = store.watch_history.filter((h) => String(h.account_id) !== id);
      store.saved_videos = store.saved_videos.filter((v) => String(v.account_id) !== id);
      store.comment_drafts = store.comment_drafts.filter((d) => String(d.account_id) !== id);
    });
    await logActivity(id, 'Account Removed', `Removed ${existing.localLabel || existing.displayName}`);
    const activeId = await getActiveAccountId();
    if (activeId === id) {
      const remaining = await listAccounts();
      await setActiveAccountId(remaining[0]?.id ?? null);
    }
    return true;
  }

  const pool = await ensurePgSchema();
  await pool.query('DELETE FROM accounts WHERE id = $1', [id]);
  await logActivity(id, 'Account Removed', `Removed ${existing.localLabel || existing.displayName}`);
  const activeId = await getActiveAccountId();
  if (activeId === id) {
    const remaining = await listAccounts();
    await setActiveAccountId(remaining[0]?.id ?? null);
  }
  return true;
}

export async function replaceTabsForAccount(
  accountId: string,
  tabs: WorkspaceTab[],
): Promise<WorkspaceTab[]> {
  const account = await getAccountById(accountId);
  if (!account) return [];
  const now = new Date().toISOString();

  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      store.account_tabs = store.account_tabs.filter((t) => String(t.account_id) !== accountId);
      tabs.forEach((tab, index) => {
        store.account_tabs.push({
          id: tab.id,
          account_id: accountId,
          title: tab.title,
          route_json: JSON.stringify(tab.route),
          history_json: JSON.stringify(tab.history),
          history_index: tab.historyIndex,
          is_active: tab.isActive ? 1 : 0,
          sort_order: index,
          updated_at: tab.updatedAt || now,
        });
      });
    });
    return listTabsForAccount(accountId);
  }

  const pool = await ensurePgSchema();
  const client: PoolClient = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM account_tabs WHERE account_id = $1', [accountId]);
    for (let index = 0; index < tabs.length; index++) {
      const tab = tabs[index];
      await client.query(
        `INSERT INTO account_tabs (id, account_id, title, route_json, history_json, history_index, is_active, sort_order, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          tab.id,
          accountId,
          tab.title,
          JSON.stringify(tab.route),
          JSON.stringify(tab.history),
          tab.historyIndex,
          tab.isActive ? 1 : 0,
          index,
          tab.updatedAt || now,
        ],
      );
    }
    await client.query('COMMIT');
    return listTabsForAccount(accountId);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function listSavedVideos(accountId: string): Promise<SavedVideo[]> {
  if (!usePostgres()) {
    const rows = readLocalStore()
      .saved_videos.filter((v) => String(v.account_id) === accountId)
      .sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));
    return rows.map(mapSavedVideoRow);
  }
  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>(
    'SELECT * FROM saved_videos WHERE account_id = $1 ORDER BY updated_at DESC',
    [accountId],
  );
  return res.rows.map(mapSavedVideoRow);
}

export async function saveVideoForAccount(input: {
  accountId: string;
  videoId: string;
  url: string;
  title: string;
  channelTitle?: string;
  thumbnailUrl?: string;
  folder?: string;
  notes?: string;
}): Promise<SavedVideo> {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const rowPayload: Record<string, unknown> = {
    id,
    account_id: input.accountId,
    video_id: input.videoId,
    url: input.url,
    title: input.title,
    channel_title: input.channelTitle ?? '',
    thumbnail_url: input.thumbnailUrl ?? `https://i.ytimg.com/vi/${input.videoId}/hqdefault.jpg`,
    folder: input.folder?.trim() || 'Research',
    notes: input.notes ?? '',
    created_at: now,
    updated_at: now,
  };

  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      store.saved_videos.push(rowPayload);
    });
    await logActivity(input.accountId, 'Saved Video', input.title);
    return mapSavedVideoRow(rowPayload);
  }

  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>(
    `INSERT INTO saved_videos (id, account_id, video_id, url, title, channel_title, thumbnail_url, folder, notes, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      id,
      input.accountId,
      input.videoId,
      input.url,
      input.title,
      rowPayload.channel_title,
      rowPayload.thumbnail_url,
      rowPayload.folder,
      rowPayload.notes,
      now,
      now,
    ],
  );
  await logActivity(input.accountId, 'Saved Video', input.title);
  return mapSavedVideoRow(res.rows[0]);
}

export async function updateSavedVideo(
  id: string,
  accountId: string,
  patch: { folder?: string; notes?: string; title?: string },
): Promise<SavedVideo | null> {
  const now = new Date().toISOString();

  if (!usePostgres()) {
    const updated = await mutateLocalStore((store) => {
      const existing = store.saved_videos.find(
        (v) => String(v.id) === id && String(v.account_id) === accountId,
      );
      if (!existing) return null;
      if (patch.folder !== undefined) existing.folder = patch.folder.trim() || 'Research';
      if (patch.notes !== undefined) existing.notes = patch.notes;
      if (patch.title !== undefined) existing.title = patch.title.trim() || String(existing.title);
      existing.updated_at = now;
      return mapSavedVideoRow(existing);
    });
    return updated;
  }

  const pool = await ensurePgSchema();
  const existingRes = await pool.query<Record<string, unknown>>(
    'SELECT * FROM saved_videos WHERE id = $1 AND account_id = $2',
    [id, accountId],
  );
  const existing = existingRes.rows[0];
  if (!existing) return null;

  const updatedRes = await pool.query<Record<string, unknown>>(
    `UPDATE saved_videos SET folder = $1, notes = $2, title = $3, updated_at = $4
     WHERE id = $5 AND account_id = $6 RETURNING *`,
    [
      patch.folder !== undefined ? patch.folder.trim() || 'Research' : String(existing.folder),
      patch.notes !== undefined ? patch.notes : String(existing.notes),
      patch.title !== undefined ? patch.title.trim() || String(existing.title) : String(existing.title),
      now,
      id,
      accountId,
    ],
  );
  return mapSavedVideoRow(updatedRes.rows[0]);
}

export async function deleteSavedVideo(id: string, accountId: string): Promise<boolean> {
  if (!usePostgres()) {
    return mutateLocalStore((store) => {
      const before = store.saved_videos.length;
      store.saved_videos = store.saved_videos.filter(
        (v) => !(String(v.id) === id && String(v.account_id) === accountId),
      );
      return store.saved_videos.length < before;
    });
  }
  const pool = await ensurePgSchema();
  const res = await pool.query('DELETE FROM saved_videos WHERE id = $1 AND account_id = $2', [
    id,
    accountId,
  ]);
  return (res.rowCount ?? 0) > 0;
}

export async function listCommentDrafts(accountId: string): Promise<CommentDraft[]> {
  if (!usePostgres()) {
    const rows = readLocalStore()
      .comment_drafts.filter((d) => String(d.account_id) === accountId)
      .sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));
    return rows.map(mapDraftRow);
  }
  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>(
    'SELECT * FROM comment_drafts WHERE account_id = $1 ORDER BY updated_at DESC',
    [accountId],
  );
  return res.rows.map(mapDraftRow);
}

export async function createCommentDraft(input: {
  accountId: string;
  videoId?: string;
  videoTitle?: string;
  videoUrl?: string;
  category?: string;
  content: string;
  status?: CommentDraftStatus;
}): Promise<CommentDraft> {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const rowPayload: Record<string, unknown> = {
    id,
    account_id: input.accountId,
    video_id: input.videoId ?? '',
    video_title: input.videoTitle ?? '',
    video_url: input.videoUrl ?? '',
    category: input.category?.trim() || 'General',
    content: input.content.trim(),
    status: input.status ?? 'draft',
    created_at: now,
    updated_at: now,
  };

  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      store.comment_drafts.push(rowPayload);
    });
    await logActivity(input.accountId, 'Comment Draft Saved', input.videoTitle || 'Custom comment draft');
    return mapDraftRow(rowPayload);
  }

  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>(
    `INSERT INTO comment_drafts (id, account_id, video_id, video_title, video_url, category, content, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [
      id,
      input.accountId,
      rowPayload.video_id,
      rowPayload.video_title,
      rowPayload.video_url,
      rowPayload.category,
      rowPayload.content,
      rowPayload.status,
      now,
      now,
    ],
  );
  await logActivity(input.accountId, 'Comment Draft Saved', input.videoTitle || 'Custom comment draft');
  return mapDraftRow(res.rows[0]);
}

export async function updateCommentDraft(
  id: string,
  accountId: string,
  patch: {
    content?: string;
    category?: string;
    status?: CommentDraftStatus;
    videoTitle?: string;
    videoUrl?: string;
  },
): Promise<CommentDraft | null> {
  const now = new Date().toISOString();

  if (!usePostgres()) {
    return mutateLocalStore((store) => {
      const existing = store.comment_drafts.find(
        (d) => String(d.id) === id && String(d.account_id) === accountId,
      );
      if (!existing) return null;
      if (patch.content !== undefined) existing.content = patch.content.trim();
      if (patch.category !== undefined) existing.category = patch.category.trim() || 'General';
      if (patch.status !== undefined) existing.status = patch.status;
      if (patch.videoTitle !== undefined) existing.video_title = patch.videoTitle;
      if (patch.videoUrl !== undefined) existing.video_url = patch.videoUrl;
      existing.updated_at = now;
      return mapDraftRow(existing);
    });
  }

  const pool = await ensurePgSchema();
  const existingRes = await pool.query<Record<string, unknown>>(
    'SELECT * FROM comment_drafts WHERE id = $1 AND account_id = $2',
    [id, accountId],
  );
  const existing = existingRes.rows[0];
  if (!existing) return null;

  const updatedRes = await pool.query<Record<string, unknown>>(
    `UPDATE comment_drafts
     SET content = $1, category = $2, status = $3, video_title = $4, video_url = $5, updated_at = $6
     WHERE id = $7 AND account_id = $8 RETURNING *`,
    [
      patch.content !== undefined ? patch.content.trim() : String(existing.content),
      patch.category !== undefined ? patch.category.trim() || 'General' : String(existing.category),
      patch.status !== undefined ? patch.status : String(existing.status),
      patch.videoTitle !== undefined ? patch.videoTitle : String(existing.video_title),
      patch.videoUrl !== undefined ? patch.videoUrl : String(existing.video_url),
      now,
      id,
      accountId,
    ],
  );
  return mapDraftRow(updatedRes.rows[0]);
}

export async function deleteCommentDraft(id: string, accountId: string): Promise<boolean> {
  if (!usePostgres()) {
    return mutateLocalStore((store) => {
      const before = store.comment_drafts.length;
      store.comment_drafts = store.comment_drafts.filter(
        (d) => !(String(d.id) === id && String(d.account_id) === accountId),
      );
      return store.comment_drafts.length < before;
    });
  }
  const pool = await ensurePgSchema();
  const res = await pool.query('DELETE FROM comment_drafts WHERE id = $1 AND account_id = $2', [
    id,
    accountId,
  ]);
  return (res.rowCount ?? 0) > 0;
}

export async function listWatchHistory(accountId: string, limit = 50): Promise<WatchHistoryItem[]> {
  if (!usePostgres()) {
    const rows = readLocalStore()
      .watch_history.filter((h) => String(h.account_id) === accountId)
      .sort((a, b) => String(b.visited_at ?? '').localeCompare(String(a.visited_at ?? '')))
      .slice(0, limit);
    return rows.map(mapHistoryRow);
  }
  const pool = await ensurePgSchema();
  const res = await pool.query<Record<string, unknown>>(
    'SELECT * FROM watch_history WHERE account_id = $1 ORDER BY visited_at DESC LIMIT $2',
    [accountId, limit],
  );
  return res.rows.map(mapHistoryRow);
}

export async function recordWatchHistory(input: {
  accountId: string;
  itemType: WatchHistoryItem['itemType'];
  itemId: string;
  title: string;
  subtitle?: string;
  thumbnailUrl?: string;
  url?: string;
}): Promise<WatchHistoryItem> {
  const now = new Date().toISOString();

  if (!usePostgres()) {
    return mutateLocalStore((store) => {
      const accountRows = store.watch_history
        .filter((h) => String(h.account_id) === input.accountId)
        .sort((a, b) => String(b.visited_at ?? '').localeCompare(String(a.visited_at ?? '')));
      const latest = accountRows[0];
      if (
        latest &&
        String(latest.item_type) === input.itemType &&
        String(latest.item_id) === input.itemId
      ) {
        latest.visited_at = now;
        latest.title = input.title;
        latest.subtitle = input.subtitle ?? String(latest.subtitle ?? '');
        return mapHistoryRow(latest);
      }

      const row: Record<string, unknown> = {
        id: crypto.randomUUID(),
        account_id: input.accountId,
        item_type: input.itemType,
        item_id: input.itemId,
        title: input.title,
        subtitle: input.subtitle ?? '',
        thumbnail_url: input.thumbnailUrl ?? '',
        url: input.url ?? '',
        visited_at: now,
      };
      store.watch_history.push(row);
      return mapHistoryRow(row);
    });
  }

  const pool = await ensurePgSchema();
  const latestRes = await pool.query<Record<string, unknown>>(
    'SELECT * FROM watch_history WHERE account_id = $1 ORDER BY visited_at DESC LIMIT 1',
    [input.accountId],
  );
  const latest = latestRes.rows[0];

  if (
    latest &&
    String(latest.item_type) === input.itemType &&
    String(latest.item_id) === input.itemId
  ) {
    const updatedRes = await pool.query<Record<string, unknown>>(
      'UPDATE watch_history SET visited_at = $1, title = $2, subtitle = $3 WHERE id = $4 RETURNING *',
      [now, input.title, input.subtitle ?? String(latest.subtitle ?? ''), String(latest.id)],
    );
    return mapHistoryRow(updatedRes.rows[0]);
  }

  const id = crypto.randomUUID();
  const insertedRes = await pool.query<Record<string, unknown>>(
    `INSERT INTO watch_history (id, account_id, item_type, item_id, title, subtitle, thumbnail_url, url, visited_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [
      id,
      input.accountId,
      input.itemType,
      input.itemId,
      input.title,
      input.subtitle ?? '',
      input.thumbnailUrl ?? '',
      input.url ?? '',
      now,
    ],
  );
  return mapHistoryRow(insertedRes.rows[0]);
}

export async function clearWatchHistory(accountId: string): Promise<void> {
  if (!usePostgres()) {
    await mutateLocalStore((store) => {
      store.watch_history = store.watch_history.filter((h) => String(h.account_id) !== accountId);
    });
    await logActivity(accountId, 'History Cleared', 'Cleared workspace browsing history');
    return;
  }
  const pool = await ensurePgSchema();
  await pool.query('DELETE FROM watch_history WHERE account_id = $1', [accountId]);
  await logActivity(accountId, 'History Cleared', 'Cleared workspace browsing history');
}

export async function seedPreviewWorkspace(): Promise<Account[]> {
  const existing = await listAccounts();
  if (existing.length > 0) return existing;

  const acc1 = await upsertGoogleAccount({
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

  const acc2 = await upsertGoogleAccount({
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

  await saveVideoForAccount({
    accountId: acc1.id,
    videoId: 'M7lc1UVf-VE',
    url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    title: 'YouTube Developers Live: Embedded Player Architecture',
    channelTitle: 'Google for Developers',
    folder: 'Research',
    notes: 'Reference video for IFrame Player API integration and event hooks.',
  });

  await createCommentDraft({
    accountId: acc1.id,
    videoId: 'M7lc1UVf-VE',
    videoTitle: 'YouTube Developers Live: Embedded Player Architecture',
    videoUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    category: 'Feedback',
    content:
      'Clean breakdown of the player state events at 04:20 — helpful reference for multi-tab workspace playback.',
    status: 'ready',
  });

  await saveVideoForAccount({
    accountId: acc2.id,
    videoId: 'aqz-KE-bpKQ',
    url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K — Open Movie Reference',
    channelTitle: 'Blender Foundation',
    folder: 'Inspiration',
    notes: 'Color grading & pacing benchmark for studio intro sequence.',
  });

  await createCommentDraft({
    accountId: acc2.id,
    videoId: 'aqz-KE-bpKQ',
    videoTitle: 'Big Buck Bunny 60fps 4K — Open Movie Reference',
    videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    category: 'Pinned Reply',
    content: 'The 60fps motion clarity in the forest tracking shots still holds up remarkably well.',
    status: 'draft',
  });

  await recordWatchHistory({
    accountId: acc1.id,
    itemType: 'video',
    itemId: 'M7lc1UVf-VE',
    title: 'YouTube Developers Live: Embedded Player Architecture',
    subtitle: 'Google for Developers',
    thumbnailUrl: 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
  });

  await setActiveAccountId(acc1.id);
  return listAccounts();
}

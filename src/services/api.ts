import type {
  Account,
  ActivityItem,
  AppSettings,
  CommentDraft,
  CommentDraftStatus,
  SavedVideo,
  WatchHistoryItem,
  WorkspaceTab,
  YouTubeComment,
  YouTubePlaylist,
  YouTubeSubscription,
  YouTubeVideoItem,
} from '../types';

export interface WorkspaceBootstrap {
  accounts: Account[];
  activeAccountId: string | null;
  activeAccount: Account | null;
  tabs: WorkspaceTab[];
  savedVideos: SavedVideo[];
  commentDrafts: CommentDraft[];
  watchHistory: WatchHistoryItem[];
  activity: ActivityItem[];
  settings: AppSettings;
  dbPath: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  reason?: string;
  helpUrl?: string;

  constructor(message: string, status: number, code?: string, reason?: string, helpUrl?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.reason = reason;
    this.helpUrl = helpUrl;
  }
}

async function requestJson<T>(url: string, options: RequestInit = {}, bearerToken?: string | null): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (bearerToken) {
    // Use a custom header rather than Authorization: Bearer so Cloud Run / preview proxies
    // do not intercept Google OAuth access tokens before reaching Express.
    headers.set('X-YouTube-Access-Token', bearerToken);
  }

  const response = await fetch(url, { ...options, headers });
  const rawText = await response.text();
  let data: Record<string, unknown> = {};
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    const fallbackText = rawText && !rawText.trim().startsWith('<') ? rawText.trim().slice(0, 220) : '';
    throw new ApiError(
      String(data.error ?? (fallbackText || `Request failed (${response.status})`)),
      response.status,
      data.code ? String(data.code) : undefined,
      data.reason ? String(data.reason) : undefined,
      data.helpUrl ? String(data.helpUrl) : undefined,
    );
  }
  return data as T;
}

export const api = {
  getWorkspace(): Promise<WorkspaceBootstrap> {
    return requestJson('/api/workspace');
  },

  seedPreviewAccounts(): Promise<{ accounts: Account[]; activeAccountId: string | null }> {
    return requestJson('/api/accounts/seed-preview', { method: 'POST' });
  },

  fetchGoogleProfile(accessToken: string): Promise<{
    googleSub: string;
    displayName: string;
    email: string;
    avatarUrl: string;
    channelId: string;
    channelTitle: string;
    channelHandle: string;
    channelDescription: string;
    channelThumbnail: string;
    subscriberCount: number;
    videoCount: number;
    viewCount: number;
    uploadsPlaylistId: string;
    youtubeApiWarning?: {
      message: string;
      code?: string;
      reason?: string;
      helpUrl?: string;
    };
  }> {
    return requestJson('/api/yt/me', {}, accessToken);
  },

  connectAccount(payload: Record<string, unknown>): Promise<{ account: Account }> {
    return requestJson('/api/accounts/connect', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  selectAccount(accountId: string): Promise<{
    account: Account;
    tabs: WorkspaceTab[];
    savedVideos: SavedVideo[];
    commentDrafts: CommentDraft[];
    watchHistory: WatchHistoryItem[];
    activity: ActivityItem[];
  }> {
    return requestJson(`/api/accounts/${encodeURIComponent(accountId)}/select`, { method: 'POST' });
  },

  renameAccount(accountId: string, localLabel: string): Promise<{ account: Account }> {
    return requestJson(`/api/accounts/${encodeURIComponent(accountId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ localLabel }),
    });
  },

  removeAccount(accountId: string): Promise<{ ok: boolean; activeAccountId: string | null }> {
    return requestJson(`/api/accounts/${encodeURIComponent(accountId)}`, { method: 'DELETE' });
  },

  saveAccountTabs(accountId: string, tabs: WorkspaceTab[]): Promise<{ tabs: WorkspaceTab[] }> {
    return requestJson(`/api/accounts/${encodeURIComponent(accountId)}/tabs`, {
      method: 'PUT',
      body: JSON.stringify({ tabs }),
    });
  },

  lookupYouTubeOembed(url: string): Promise<{
    videoId: string;
    url: string;
    title: string;
    channelTitle: string;
    thumbnailUrl: string;
  }> {
    return requestJson(`/api/yt/oembed?url=${encodeURIComponent(url)}`);
  },

  saveVideo(
    accountId: string,
    payload: {
      url: string;
      title?: string;
      channelTitle?: string;
      thumbnailUrl?: string;
      folder?: string;
      notes?: string;
    },
  ): Promise<{ savedVideo: SavedVideo }> {
    return requestJson(`/api/accounts/${encodeURIComponent(accountId)}/saved-videos`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSavedVideo(
    accountId: string,
    videoRowId: string,
    patch: { folder?: string; notes?: string; title?: string },
  ): Promise<{ savedVideo: SavedVideo }> {
    return requestJson(
      `/api/accounts/${encodeURIComponent(accountId)}/saved-videos/${encodeURIComponent(videoRowId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    );
  },

  deleteSavedVideo(accountId: string, videoRowId: string): Promise<{ ok: boolean }> {
    return requestJson(
      `/api/accounts/${encodeURIComponent(accountId)}/saved-videos/${encodeURIComponent(videoRowId)}`,
      { method: 'DELETE' },
    );
  },

  createDraft(
    accountId: string,
    payload: {
      videoId?: string;
      videoTitle?: string;
      videoUrl?: string;
      category?: string;
      content: string;
      status?: CommentDraftStatus;
    },
  ): Promise<{ commentDraft: CommentDraft }> {
    return requestJson(`/api/accounts/${encodeURIComponent(accountId)}/drafts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDraft(
    accountId: string,
    draftId: string,
    patch: {
      content?: string;
      category?: string;
      status?: CommentDraftStatus;
      videoTitle?: string;
      videoUrl?: string;
    },
  ): Promise<{ commentDraft: CommentDraft }> {
    return requestJson(
      `/api/accounts/${encodeURIComponent(accountId)}/drafts/${encodeURIComponent(draftId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    );
  },

  deleteDraft(accountId: string, draftId: string): Promise<{ ok: boolean }> {
    return requestJson(
      `/api/accounts/${encodeURIComponent(accountId)}/drafts/${encodeURIComponent(draftId)}`,
      { method: 'DELETE' },
    );
  },

  recordHistory(
    accountId: string,
    payload: {
      itemType: WatchHistoryItem['itemType'];
      itemId: string;
      title: string;
      subtitle?: string;
      thumbnailUrl?: string;
      url?: string;
    },
  ): Promise<{ entry: WatchHistoryItem }> {
    return requestJson(`/api/accounts/${encodeURIComponent(accountId)}/history`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  clearHistory(accountId: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/accounts/${encodeURIComponent(accountId)}/history`, { method: 'DELETE' });
  },

  updateSettings(patch: Partial<AppSettings>): Promise<{ settings: AppSettings }> {
    return requestJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  getActivity(): Promise<{ activity: ActivityItem[] }> {
    return requestJson('/api/activity');
  },

  // Authenticated YouTube Data API endpoints
  getYouTubeHome(token: string): Promise<{ videos: YouTubeVideoItem[]; subscriptions: YouTubeSubscription[] }> {
    return requestJson('/api/yt/home', {}, token);
  },

  searchYouTube(
    token: string,
    params: { q?: string; type?: string; order?: string; channelId?: string },
  ): Promise<{ items: YouTubeVideoItem[] }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.type) qs.set('type', params.type);
    if (params.order) qs.set('order', params.order);
    if (params.channelId) qs.set('channelId', params.channelId);
    return requestJson(`/api/yt/search?${qs.toString()}`, {}, token);
  },

  getSubscriptions(token: string): Promise<{ subscriptions: YouTubeSubscription[] }> {
    return requestJson('/api/yt/subscriptions', {}, token);
  },

  getPlaylists(token: string): Promise<{ playlists: YouTubePlaylist[] }> {
    return requestJson('/api/yt/playlists', {}, token);
  },

  getPlaylistItems(token: string, playlistId: string): Promise<{ items: YouTubeVideoItem[] }> {
    return requestJson(`/api/yt/playlist-items?playlistId=${encodeURIComponent(playlistId)}`, {}, token);
  },

  getVideoDetail(
    videoId: string,
    token?: string | null,
  ): Promise<{ video: YouTubeVideoItem; comments: YouTubeComment[]; apiConnected: boolean }> {
    return requestJson(`/api/yt/video/${encodeURIComponent(videoId)}`, {}, token);
  },

  getStudioOverview(
    token: string,
    channelId: string,
    uploadsPlaylistId: string,
  ): Promise<{ videos: YouTubeVideoItem[]; recentComments: YouTubeComment[] }> {
    const qs = new URLSearchParams({ channelId, uploadsPlaylistId });
    return requestJson(`/api/yt/studio?${qs.toString()}`, {}, token);
  },
};

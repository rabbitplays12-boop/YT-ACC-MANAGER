export type WorkspaceSection =
  | 'home'
  | 'search'
  | 'subscriptions'
  | 'history'
  | 'playlists'
  | 'channel'
  | 'videos'
  | 'studio'
  | 'watch'
  | 'saved'
  | 'accounts'
  | 'settings';

export interface WorkspaceRoute {
  section: WorkspaceSection;
  query?: string;
  videoId?: string;
  videoTitle?: string;
  channelId?: string;
  channelTitle?: string;
  playlistId?: string;
  playlistTitle?: string;
}

export interface TabHistoryEntry {
  route: WorkspaceRoute;
  title: string;
  address: string;
}

export interface WorkspaceTab {
  id: string;
  accountId: string;
  title: string;
  route: WorkspaceRoute;
  history: TabHistoryEntry[];
  historyIndex: number;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface Account {
  id: string;
  googleSub: string;
  displayName: string;
  localLabel: string;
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
  isPreview: boolean;
  createdAt: string;
  updatedAt: string;
  lastAccessedAt: string;
}

export interface SavedVideo {
  id: string;
  accountId: string;
  videoId: string;
  url: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  folder: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type CommentDraftStatus = 'draft' | 'ready' | 'posted';

export interface CommentDraft {
  id: string;
  accountId: string;
  videoId: string;
  videoTitle: string;
  videoUrl: string;
  category: string;
  content: string;
  status: CommentDraftStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WatchHistoryItem {
  id: string;
  accountId: string;
  itemType: 'video' | 'search' | 'channel' | 'playlist';
  itemId: string;
  title: string;
  subtitle: string;
  thumbnailUrl: string;
  url: string;
  visitedAt: string;
}

export interface ActivityItem {
  id: string;
  accountId: string;
  accountName?: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  defaultSection: WorkspaceSection;
  density: 'comfortable' | 'compact';
  openExternalInNewTab: boolean;
}

export interface YouTubeVideoItem {
  id: string;
  kind?: 'video' | 'channel' | 'playlist';
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl: string;
  durationIso?: string;
  viewCount?: number;
  likeCount?: number;
  commentCount?: number;
  privacyStatus?: string;
}

export interface YouTubeSubscription {
  id: string;
  channelId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  publishedAt: string;
  totalItemCount?: number;
  newItemCount?: number;
}

export interface YouTubePlaylist {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  itemCount: number;
  privacyStatus: string;
  publishedAt: string;
}

export interface YouTubeComment {
  id: string;
  authorDisplayName: string;
  authorProfileImageUrl: string;
  textDisplay: string;
  likeCount: number;
  publishedAt: string;
  totalReplyCount: number;
}

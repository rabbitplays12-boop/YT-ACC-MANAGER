import type { TabHistoryEntry, WorkspaceRoute, WorkspaceSection, WorkspaceTab } from '../types';

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const VALID_SECTIONS: ReadonlySet<WorkspaceSection> = new Set([
  'home',
  'search',
  'subscriptions',
  'history',
  'playlists',
  'channel',
  'videos',
  'studio',
  'watch',
  'saved',
  'accounts',
  'settings',
]);

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate) && /^(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase().replace(/^www\.|^m\./, '');

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return VIDEO_ID_REGEX.test(seg) ? seg : null;
    }

    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = parsed.searchParams.get('v');
      if (vParam && VIDEO_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(segments[0])) {
        const id = segments[1];
        return VIDEO_ID_REGEX.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function buildCanonicalYouTubeUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function formatRouteAddress(route: WorkspaceRoute): string {
  switch (route.section) {
    case 'watch':
      return route.videoId ? `https://www.youtube.com/watch?v=${route.videoId}` : 'yt://watch';
    case 'search':
      return route.query ? `yt://search?q=${encodeURIComponent(route.query)}` : 'yt://search';
    case 'playlists':
      return route.playlistId ? `yt://playlists/${route.playlistId}` : 'yt://playlists';
    case 'channel':
      return route.channelId ? `yt://channel/${route.channelId}` : 'yt://channel';
    default:
      return `yt://${route.section}`;
  }
}

export function formatRouteTitle(route: WorkspaceRoute): string {
  switch (route.section) {
    case 'home':
      return 'Home';
    case 'search':
      return route.query ? `Search: ${route.query}` : 'Search YouTube';
    case 'subscriptions':
      return 'Subscriptions';
    case 'history':
      return 'History';
    case 'playlists':
      return route.playlistTitle ? `Playlist: ${route.playlistTitle}` : 'Playlists';
    case 'channel':
      return route.channelTitle ? route.channelTitle : 'Channel';
    case 'videos':
      return 'Videos';
    case 'studio':
      return 'YouTube Studio';
    case 'watch':
      return route.videoTitle ? route.videoTitle : `Watch (${route.videoId ?? 'Video'})`;
    case 'saved':
      return 'Saved & Drafts';
    case 'accounts':
      return 'Accounts';
    case 'settings':
      return 'Settings';
    default:
      return 'Home';
  }
}

export function parseBrowserBarInput(rawInput: string): WorkspaceRoute {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { section: 'home' };
  }

  if (trimmed.toLowerCase().startsWith('yt://')) {
    const rest = trimmed.slice(5);
    const [pathPart, queryString = ''] = rest.split('?');
    const segments = pathPart.split('/').filter(Boolean);
    const sectionCandidate = (segments[0] ?? 'home').toLowerCase() as WorkspaceSection;

    if (sectionCandidate === 'search') {
      const params = new URLSearchParams(queryString);
      return { section: 'search', query: params.get('q') ?? '' };
    }
    if (sectionCandidate === 'watch' && segments[1] && VIDEO_ID_REGEX.test(segments[1])) {
      return { section: 'watch', videoId: segments[1] };
    }
    if (sectionCandidate === 'playlists' && segments[1]) {
      return { section: 'playlists', playlistId: segments[1] };
    }
    if (sectionCandidate === 'channel' && segments[1]) {
      return { section: 'channel', channelId: segments[1] };
    }
    if (VALID_SECTIONS.has(sectionCandidate)) {
      return { section: sectionCandidate };
    }
    return { section: 'home' };
  }

  const videoId = extractYouTubeVideoId(trimmed);
  if (videoId) {
    return { section: 'watch', videoId };
  }

  // Handle youtube.com/results?search_query=...
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase().replace(/^www\.|^m\./, '');
    if (host === 'youtube.com') {
      const sq = parsed.searchParams.get('search_query');
      if (sq) {
        return { section: 'search', query: sq };
      }
      const listId = parsed.searchParams.get('list');
      if (listId && parsed.pathname === '/playlist') {
        return { section: 'playlists', playlistId: listId };
      }
      if (parsed.pathname === '/feed/subscriptions') {
        return { section: 'subscriptions' };
      }
      if (parsed.pathname === '/feed/history') {
        return { section: 'history' };
      }
      if (parsed.pathname.startsWith('/channel/')) {
        const chId = parsed.pathname.split('/')[2];
        if (chId) return { section: 'channel', channelId: chId };
      }
    }
  } catch {
    // Fall through to plain search query
  }

  return { section: 'search', query: trimmed };
}

export function pushTabHistory(tab: WorkspaceTab, route: WorkspaceRoute, customTitle?: string): WorkspaceTab {
  const title = customTitle ?? formatRouteTitle(route);
  const address = formatRouteAddress(route);
  const entry: TabHistoryEntry = { route, title, address };

  const truncated = tab.history.slice(0, tab.historyIndex + 1);
  const current = truncated[truncated.length - 1];
  if (current && current.address === address && current.title === title) {
    return {
      ...tab,
      title,
      route,
      updatedAt: new Date().toISOString(),
    };
  }

  const nextHistory = [...truncated, entry];
  return {
    ...tab,
    title,
    route,
    history: nextHistory,
    historyIndex: nextHistory.length - 1,
    updatedAt: new Date().toISOString(),
  };
}

export function goBackTab(tab: WorkspaceTab): WorkspaceTab {
  if (tab.historyIndex <= 0) return tab;
  const nextIndex = tab.historyIndex - 1;
  const target = tab.history[nextIndex];
  return {
    ...tab,
    title: target.title,
    route: target.route,
    historyIndex: nextIndex,
    updatedAt: new Date().toISOString(),
  };
}

export function goForwardTab(tab: WorkspaceTab): WorkspaceTab {
  if (tab.historyIndex >= tab.history.length - 1) return tab;
  const nextIndex = tab.historyIndex + 1;
  const target = tab.history[nextIndex];
  return {
    ...tab,
    title: target.title,
    route: target.route,
    historyIndex: nextIndex,
    updatedAt: new Date().toISOString(),
  };
}

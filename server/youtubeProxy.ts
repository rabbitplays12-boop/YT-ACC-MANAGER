import express from 'express';
import { parseGoogleApiErrorPayload } from '../src/utils/youtubeErrors.ts';
import { extractYouTubeVideoId, buildCanonicalYouTubeUrl } from '../src/utils/youtubeUrl.ts';
import type { YouTubeComment, YouTubePlaylist, YouTubeSubscription, YouTubeVideoItem } from '../src/types.ts';

export const youtubeRouter = express.Router();

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';

function extractAccessToken(req: express.Request): string | null {
  const customHeader = req.headers['x-youtube-access-token'];
  if (typeof customHeader === 'string' && customHeader.trim().length > 10) {
    return customHeader.trim();
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 10 ? token : null;
}

type StructuredApiError = Error & {
  status?: number;
  code?: string;
  reason?: string;
  helpUrl?: string;
};

async function ytFetch<T>(url: string, token: string | null): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let requestUrl = url;

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  } else if (process.env.YOUTUBE_API_KEY) {
    const separator = requestUrl.includes('?') ? '&' : '?';
    requestUrl = `${requestUrl}${separator}key=${encodeURIComponent(process.env.YOUTUBE_API_KEY)}`;
  }

  const response = await fetch(requestUrl, { headers });
  const rawText = await response.text();
  let data: Record<string, unknown> = {};
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    data = { error: { message: rawText.slice(0, 300) || `HTTP ${response.status}` } };
  }

  if (!response.ok) {
    const parsed = parseGoogleApiErrorPayload(response.status, data);
    const safeUrl = url.split('?')[0];
    console.error(
      `[YouTube API Error] ${response.status} ${safeUrl} code=${parsed.code} reason=${parsed.reason} message=${parsed.message}`,
    );

    const error = new Error(parsed.message) as StructuredApiError;
    error.status = parsed.status;
    error.code = parsed.code;
    error.reason = parsed.reason;
    error.helpUrl = parsed.helpUrl;
    throw error;
  }

  return data as T;
}

function handleApiError(res: express.Response, err: unknown): void {
  const e = err as StructuredApiError;
  const status = e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
  res.status(status).json({
    error: e.message || 'YouTube API error',
    code: e.code || 'YOUTUBE_API_ERROR',
    reason: e.reason || '',
    helpUrl: e.helpUrl,
  });
}

function mapVideoItem(raw: Record<string, unknown>): YouTubeVideoItem {
  const snippet = (raw.snippet ?? {}) as Record<string, unknown>;
  const statistics = (raw.statistics ?? {}) as Record<string, unknown>;
  const contentDetails = (raw.contentDetails ?? {}) as Record<string, unknown>;
  const status = (raw.status ?? {}) as Record<string, unknown>;
  const thumbnails = (snippet.thumbnails ?? {}) as Record<string, Record<string, unknown>>;
  const thumb =
    String(thumbnails.maxres?.url ?? thumbnails.high?.url ?? thumbnails.medium?.url ?? thumbnails.default?.url ?? '');

  let id = '';
  let kind: YouTubeVideoItem['kind'] = 'video';
  if (typeof raw.id === 'string') {
    id = raw.id;
  } else if (raw.id && typeof raw.id === 'object') {
    const idObj = raw.id as Record<string, unknown>;
    if (idObj.videoId) {
      id = String(idObj.videoId);
      kind = 'video';
    } else if (idObj.channelId) {
      id = String(idObj.channelId);
      kind = 'channel';
    } else if (idObj.playlistId) {
      id = String(idObj.playlistId);
      kind = 'playlist';
    }
  } else if (snippet.resourceId && typeof snippet.resourceId === 'object') {
    const resObj = snippet.resourceId as Record<string, unknown>;
    id = String(resObj.videoId ?? '');
  }

  return {
    id,
    kind,
    title: String(snippet.title ?? 'Untitled Video'),
    description: String(snippet.description ?? ''),
    channelId: String(snippet.channelId ?? ''),
    channelTitle: String(snippet.channelTitle ?? ''),
    publishedAt: String(snippet.publishedAt ?? ''),
    thumbnailUrl: thumb || (id && kind === 'video' ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : ''),
    durationIso: contentDetails.duration ? String(contentDetails.duration) : undefined,
    viewCount: statistics.viewCount !== undefined ? Number(statistics.viewCount) : undefined,
    likeCount: statistics.likeCount !== undefined ? Number(statistics.likeCount) : undefined,
    commentCount: statistics.commentCount !== undefined ? Number(statistics.commentCount) : undefined,
    privacyStatus: status.privacyStatus ? String(status.privacyStatus) : undefined,
  };
}

async function enrichVideoIds(ids: string[], token: string | null): Promise<Map<string, YouTubeVideoItem>> {
  const map = new Map<string, YouTubeVideoItem>();
  const unique = Array.from(new Set(ids.filter(Boolean))).slice(0, 50);
  if (unique.length === 0) return map;

  const url = `${YOUTUBE_API_BASE}/videos?part=snippet,statistics,contentDetails,status&id=${encodeURIComponent(unique.join(','))}`;
  const data = await ytFetch<{ items?: Array<Record<string, unknown>> }>(url, token);
  for (const item of data.items ?? []) {
    const mapped = mapVideoItem(item);
    if (mapped.id) map.set(mapped.id, mapped);
  }
  return map;
}

// Public safe YouTube oEmbed endpoint (strictly allowlisted to youtube.com / youtu.be)
youtubeRouter.get('/oembed', async (req, res) => {
  const rawUrl = String(req.query.url ?? '').trim();
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    res.status(400).json({ error: 'Please provide a valid YouTube video URL or 11-character video ID.' });
    return;
  }

  const canonicalUrl = buildCanonicalYouTubeUrl(videoId);
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
    const response = await fetch(oembedUrl, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
      res.status(404).json({ error: 'Could not find public metadata for that YouTube video.' });
      return;
    }
    const payload = (await response.json()) as Record<string, unknown>;
    res.json({
      videoId,
      url: canonicalUrl,
      title: String(payload.title ?? `YouTube Video (${videoId})`),
      channelTitle: String(payload.author_name ?? 'YouTube Creator'),
      thumbnailUrl: String(payload.thumbnail_url ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
    });
  } catch {
    res.json({
      videoId,
      url: canonicalUrl,
      title: `YouTube Video (${videoId})`,
      channelTitle: 'YouTube',
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    });
  }
});

// Get authenticated Google user + their YouTube channel profile
youtubeRouter.get('/me', async (req, res) => {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Missing Google OAuth Bearer token.', code: 'TOKEN_EXPIRED' });
    return;
  }

  try {
    let youtubeApiWarning: {
      message: string;
      code?: string;
      reason?: string;
      helpUrl?: string;
    } | undefined;

    const [userInfo, channelRes] = await Promise.all([
      ytFetch<Record<string, unknown>>(GOOGLE_USERINFO_URL, token),
      ytFetch<{ items?: Array<Record<string, unknown>> }>(
        `${YOUTUBE_API_BASE}/channels?part=snippet,statistics,contentDetails&mine=true`,
        token,
      ).catch((err: StructuredApiError) => {
        youtubeApiWarning = {
          message: err.message || 'Unable to read YouTube channel details.',
          code: err.code,
          reason: err.reason,
          helpUrl: err.helpUrl,
        };
        return { items: [] };
      }),
    ]);

    const channel = channelRes.items?.[0];
    const chSnippet = (channel?.snippet ?? {}) as Record<string, unknown>;
    const chStats = (channel?.statistics ?? {}) as Record<string, unknown>;
    const chDetails = (channel?.contentDetails ?? {}) as Record<string, unknown>;
    const related = (chDetails.relatedPlaylists ?? {}) as Record<string, unknown>;
    const chThumbs = (chSnippet.thumbnails ?? {}) as Record<string, Record<string, unknown>>;

    res.json({
      googleSub: String(userInfo.sub ?? ''),
      displayName: String(userInfo.name ?? userInfo.email ?? 'Google User'),
      email: String(userInfo.email ?? ''),
      avatarUrl: String(userInfo.picture ?? ''),
      channelId: channel ? String(channel.id ?? '') : '',
      channelTitle: String(chSnippet.title ?? ''),
      channelHandle: String(chSnippet.customUrl ?? ''),
      channelDescription: String(chSnippet.description ?? ''),
      channelThumbnail: String(chThumbs.high?.url ?? chThumbs.medium?.url ?? chThumbs.default?.url ?? ''),
      subscriberCount: Number(chStats.subscriberCount ?? 0),
      videoCount: Number(chStats.videoCount ?? 0),
      viewCount: Number(chStats.viewCount ?? 0),
      uploadsPlaylistId: String(related.uploads ?? ''),
      youtubeApiWarning,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Home feed: Popular videos + subscription highlights for the authenticated account
youtubeRouter.get('/home', async (req, res) => {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Reconnect this Google account to load live YouTube feeds.', code: 'TOKEN_EXPIRED' });
    return;
  }

  try {
    const [popularRes, subsRes] = await Promise.all([
      ytFetch<{ items?: Array<Record<string, unknown>> }>(
        `${YOUTUBE_API_BASE}/videos?part=snippet,statistics,contentDetails&chart=mostPopular&maxResults=12`,
        token,
      ),
      ytFetch<{ items?: Array<Record<string, unknown>> }>(
        `${YOUTUBE_API_BASE}/subscriptions?part=snippet,contentDetails&mine=true&maxResults=8`,
        token,
      ).catch(() => ({ items: [] })),
    ]);

    const videos = (popularRes.items ?? []).map(mapVideoItem);
    const subscriptions: YouTubeSubscription[] = (subsRes.items ?? []).map((item) => {
      const snippet = (item.snippet ?? {}) as Record<string, unknown>;
      const resId = (snippet.resourceId ?? {}) as Record<string, unknown>;
      const content = (item.contentDetails ?? {}) as Record<string, unknown>;
      const thumbs = (snippet.thumbnails ?? {}) as Record<string, Record<string, unknown>>;
      return {
        id: String(item.id ?? ''),
        channelId: String(resId.channelId ?? ''),
        title: String(snippet.title ?? ''),
        description: String(snippet.description ?? ''),
        thumbnailUrl: String(thumbs.high?.url ?? thumbs.medium?.url ?? thumbs.default?.url ?? ''),
        publishedAt: String(snippet.publishedAt ?? ''),
        totalItemCount: Number(content.totalItemCount ?? 0),
        newItemCount: Number(content.newItemCount ?? 0),
      };
    });

    res.json({ videos, subscriptions });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Search YouTube as the selected account (or via optional server YOUTUBE_API_KEY)
youtubeRouter.get('/search', async (req, res) => {
  const token = extractAccessToken(req);
  if (!token && !process.env.YOUTUBE_API_KEY) {
    res.status(401).json({
      error: 'Reconnect this Google account to search via YouTube Data API.',
      code: 'TOKEN_EXPIRED',
    });
    return;
  }

  const q = String(req.query.q ?? '').trim();
  const requestedType = String(req.query.type ?? 'video');
  const order = String(req.query.order ?? 'relevance');
  const channelId = String(req.query.channelId ?? '').trim();

  if (!q && !channelId) {
    res.status(400).json({ error: 'Enter a search query.' });
    return;
  }

  const effectiveType = channelId
    ? 'video'
    : ['video', 'channel', 'playlist'].includes(requestedType)
    ? requestedType
    : 'video';

  try {
    const params = new URLSearchParams({
      part: 'snippet',
      maxResults: '18',
      type: effectiveType,
      order: ['relevance', 'date', 'viewCount', 'rating'].includes(order) ? order : 'relevance',
    });
    if (q) params.set('q', q);
    if (channelId) params.set('channelId', channelId);

    const searchData = await ytFetch<{ items?: Array<Record<string, unknown>> }>(
      `${YOUTUBE_API_BASE}/search?${params.toString()}`,
      token,
    );

    const rawItems = (searchData.items ?? []).map(mapVideoItem);
    const videoIds = rawItems.filter((item) => item.kind === 'video').map((item) => item.id);
    const enriched =
      token || process.env.YOUTUBE_API_KEY
        ? await enrichVideoIds(videoIds, token).catch(() => new Map<string, YouTubeVideoItem>())
        : new Map<string, YouTubeVideoItem>();

    const items = rawItems.map((item) =>
      item.kind === 'video' && enriched.has(item.id) ? enriched.get(item.id)! : item,
    );
    res.json({ items });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Subscriptions
youtubeRouter.get('/subscriptions', async (req, res) => {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Reconnect this Google account to view subscriptions.', code: 'TOKEN_EXPIRED' });
    return;
  }

  try {
    const data = await ytFetch<{ items?: Array<Record<string, unknown>> }>(
      `${YOUTUBE_API_BASE}/subscriptions?part=snippet,contentDetails&mine=true&maxResults=36`,
      token,
    );

    const subscriptions: YouTubeSubscription[] = (data.items ?? []).map((item) => {
      const snippet = (item.snippet ?? {}) as Record<string, unknown>;
      const resId = (snippet.resourceId ?? {}) as Record<string, unknown>;
      const content = (item.contentDetails ?? {}) as Record<string, unknown>;
      const thumbs = (snippet.thumbnails ?? {}) as Record<string, Record<string, unknown>>;
      return {
        id: String(item.id ?? ''),
        channelId: String(resId.channelId ?? ''),
        title: String(snippet.title ?? ''),
        description: String(snippet.description ?? ''),
        thumbnailUrl: String(thumbs.high?.url ?? thumbs.medium?.url ?? thumbs.default?.url ?? ''),
        publishedAt: String(snippet.publishedAt ?? ''),
        totalItemCount: Number(content.totalItemCount ?? 0),
        newItemCount: Number(content.newItemCount ?? 0),
      };
    });

    res.json({ subscriptions });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Playlists
youtubeRouter.get('/playlists', async (req, res) => {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Reconnect this Google account to load playlists.', code: 'TOKEN_EXPIRED' });
    return;
  }

  try {
    const data = await ytFetch<{ items?: Array<Record<string, unknown>> }>(
      `${YOUTUBE_API_BASE}/playlists?part=snippet,contentDetails,status&mine=true&maxResults=30`,
      token,
    );

    const playlists: YouTubePlaylist[] = (data.items ?? []).map((item) => {
      const snippet = (item.snippet ?? {}) as Record<string, unknown>;
      const content = (item.contentDetails ?? {}) as Record<string, unknown>;
      const status = (item.status ?? {}) as Record<string, unknown>;
      const thumbs = (snippet.thumbnails ?? {}) as Record<string, Record<string, unknown>>;
      return {
        id: String(item.id ?? ''),
        title: String(snippet.title ?? 'Untitled Playlist'),
        description: String(snippet.description ?? ''),
        thumbnailUrl: String(thumbs.high?.url ?? thumbs.medium?.url ?? thumbs.default?.url ?? ''),
        itemCount: Number(content.itemCount ?? 0),
        privacyStatus: String(status.privacyStatus ?? 'private'),
        publishedAt: String(snippet.publishedAt ?? ''),
      };
    });

    res.json({ playlists });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Playlist items (used for Playlists view AND Channel Uploads Videos view)
youtubeRouter.get('/playlist-items', async (req, res) => {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Reconnect this Google account to load playlist videos.', code: 'TOKEN_EXPIRED' });
    return;
  }

  const playlistId = String(req.query.playlistId ?? '').trim();
  if (!playlistId) {
    res.status(400).json({ error: 'playlistId is required.' });
    return;
  }

  try {
    const data = await ytFetch<{ items?: Array<Record<string, unknown>> }>(
      `${YOUTUBE_API_BASE}/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(playlistId)}&maxResults=24`,
      token,
    );

    const baseItems = (data.items ?? []).map(mapVideoItem);
    const enriched = await enrichVideoIds(
      baseItems.map((item) => item.id),
      token,
    ).catch(() => new Map<string, YouTubeVideoItem>());

    const items = baseItems.map((item) => (enriched.has(item.id) ? enriched.get(item.id)! : item));
    res.json({ items });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Single video details + comment threads
youtubeRouter.get('/video/:videoId', async (req, res) => {
  const videoId = String(req.params.videoId ?? '').trim();
  const validId = extractYouTubeVideoId(videoId);
  if (!validId) {
    res.status(400).json({ error: 'Invalid YouTube video ID.' });
    return;
  }

  const token = extractAccessToken(req);
  if (!token) {
    // Fallback to public oEmbed so Watch works even in offline preview mode
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(buildCanonicalYouTubeUrl(validId))}&format=json`,
      );
      if (oembedRes.ok) {
        const payload = (await oembedRes.json()) as Record<string, unknown>;
        res.json({
          video: {
            id: validId,
            kind: 'video',
            title: String(payload.title ?? `YouTube Video (${validId})`),
            description: 'Connect or reconnect a Google account to view full description, statistics, and comment threads via YouTube Data API.',
            channelId: '',
            channelTitle: String(payload.author_name ?? 'YouTube Creator'),
            publishedAt: '',
            thumbnailUrl: String(payload.thumbnail_url ?? `https://i.ytimg.com/vi/${validId}/hqdefault.jpg`),
          },
          comments: [],
          apiConnected: false,
        });
        return;
      }
    } catch {
      // ignore
    }

    res.json({
      video: {
        id: validId,
        kind: 'video',
        title: `YouTube Video (${validId})`,
        description: 'Connect or reconnect a Google account to load video statistics and comments.',
        channelId: '',
        channelTitle: 'YouTube',
        publishedAt: '',
        thumbnailUrl: `https://i.ytimg.com/vi/${validId}/hqdefault.jpg`,
      },
      comments: [],
      apiConnected: false,
    });
    return;
  }

  try {
    const [videoRes, commentsRes] = await Promise.all([
      ytFetch<{ items?: Array<Record<string, unknown>> }>(
        `${YOUTUBE_API_BASE}/videos?part=snippet,statistics,contentDetails,status&id=${encodeURIComponent(validId)}`,
        token,
      ),
      ytFetch<{ items?: Array<Record<string, unknown>> }>(
        `${YOUTUBE_API_BASE}/commentThreads?part=snippet&videoId=${encodeURIComponent(validId)}&maxResults=15&order=relevance`,
        token,
      ).catch(() => ({ items: [] })),
    ]);

    const rawVideo = videoRes.items?.[0];
    if (!rawVideo) {
      res.status(404).json({ error: 'Video not found or unavailable.' });
      return;
    }

    const comments: YouTubeComment[] = (commentsRes.items ?? []).map((thread) => {
      const top = ((thread.snippet as Record<string, unknown>)?.topLevelComment ?? {}) as Record<string, unknown>;
      const cSnippet = (top.snippet ?? {}) as Record<string, unknown>;
      return {
        id: String(thread.id ?? ''),
        authorDisplayName: String(cSnippet.authorDisplayName ?? 'YouTube User'),
        authorProfileImageUrl: String(cSnippet.authorProfileImageUrl ?? ''),
        textDisplay: String(cSnippet.textOriginal ?? cSnippet.textDisplay ?? ''),
        likeCount: Number(cSnippet.likeCount ?? 0),
        publishedAt: String(cSnippet.publishedAt ?? ''),
        totalReplyCount: Number((thread.snippet as Record<string, unknown>)?.totalReplyCount ?? 0),
      };
    });

    res.json({
      video: mapVideoItem(rawVideo),
      comments,
      apiConnected: true,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Studio overview: uploads + recent channel comments
youtubeRouter.get('/studio', async (req, res) => {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Reconnect this Google account to load YouTube Studio metrics.', code: 'TOKEN_EXPIRED' });
    return;
  }

  const channelId = String(req.query.channelId ?? '').trim();
  const uploadsPlaylistId = String(req.query.uploadsPlaylistId ?? '').trim();

  try {
    const videosPromise = uploadsPlaylistId
      ? ytFetch<{ items?: Array<Record<string, unknown>> }>(
          `${YOUTUBE_API_BASE}/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploadsPlaylistId)}&maxResults=15`,
          token,
        ).then(async (resData) => {
          const base = (resData.items ?? []).map(mapVideoItem);
          const enriched = await enrichVideoIds(
            base.map((v) => v.id),
            token,
          ).catch(() => new Map<string, YouTubeVideoItem>());
          return base.map((v) => (enriched.has(v.id) ? enriched.get(v.id)! : v));
        })
      : Promise.resolve([] as YouTubeVideoItem[]);

    const commentsPromise = channelId
      ? ytFetch<{ items?: Array<Record<string, unknown>> }>(
          `${YOUTUBE_API_BASE}/commentThreads?part=snippet&allThreadsRelatedToChannelId=${encodeURIComponent(channelId)}&maxResults=10`,
          token,
        )
          .then((resData) =>
            (resData.items ?? []).map((thread) => {
              const top = ((thread.snippet as Record<string, unknown>)?.topLevelComment ?? {}) as Record<string, unknown>;
              const cSnippet = (top.snippet ?? {}) as Record<string, unknown>;
              return {
                id: String(thread.id ?? ''),
                authorDisplayName: String(cSnippet.authorDisplayName ?? 'Viewer'),
                authorProfileImageUrl: String(cSnippet.authorProfileImageUrl ?? ''),
                textDisplay: String(cSnippet.textOriginal ?? cSnippet.textDisplay ?? ''),
                likeCount: Number(cSnippet.likeCount ?? 0),
                publishedAt: String(cSnippet.publishedAt ?? ''),
                totalReplyCount: Number((thread.snippet as Record<string, unknown>)?.totalReplyCount ?? 0),
              };
            }),
          )
          .catch(() => [] as YouTubeComment[])
      : Promise.resolve([] as YouTubeComment[]);

    const [videos, recentComments] = await Promise.all([videosPromise, commentsPromise]);
    res.json({ videos, recentComments });
  } catch (err) {
    handleApiError(res, err);
  }
});

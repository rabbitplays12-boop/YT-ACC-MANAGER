import React, { useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, KeyRound, Play, RefreshCw, Search } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type { Account, SavedVideo, YouTubeVideoItem } from '../../types';
import { extractYouTubeVideoId } from '../../utils/youtubeUrl';
import { VideoCard } from '../VideoCard';

interface SearchViewProps {
  account: Account;
  accessToken: string | null;
  initialQuery?: string;
  initialChannelId?: string;
  savedVideos: SavedVideo[];
  refreshKey: number;
  onUpdateQuery: (query: string) => void;
  onWatchVideo: (video: { id: string; title: string; channelTitle?: string; thumbnailUrl?: string }) => void;
  onSaveVideoItem: (video: YouTubeVideoItem) => void;
  onOpenChannel: (channelId: string, channelTitle: string) => void;
  onRecordSearch: (query: string) => void;
  onReconnect: () => void;
  onTokenExpired: () => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  account,
  accessToken,
  initialQuery = '',
  initialChannelId = '',
  savedVideos,
  refreshKey,
  onUpdateQuery,
  onWatchVideo,
  onSaveVideoItem,
  onOpenChannel,
  onRecordSearch,
  onReconnect,
  onTokenExpired,
}) => {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [type, setType] = useState<'video' | 'channel' | 'playlist'>('video');
  const [order, setOrder] = useState<'relevance' | 'date' | 'viewCount' | 'rating'>('relevance');
  const [results, setResults] = useState<YouTubeVideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{
    message: string;
    code?: string;
    reason?: string;
    helpUrl?: string;
  } | null>(null);

  useEffect(() => {
    setQueryInput(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let cancelled = false;
    if (!accessToken || (!initialQuery.trim() && !initialChannelId.trim())) {
      setResults([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    api
      .searchYouTube(accessToken, {
        q: initialQuery.trim(),
        type,
        order,
        channelId: initialChannelId.trim() || undefined,
      })
      .then((res) => {
        if (!cancelled) setResults(res.items);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.code === 'TOKEN_EXPIRED') {
          onTokenExpired();
        } else if (err instanceof ApiError) {
          setError({
            message: err.message,
            code: err.code,
            reason: err.reason,
            helpUrl: err.helpUrl,
          });
        } else {
          setError({
            message: err instanceof Error ? err.message : 'Search failed.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, initialQuery, initialChannelId, type, order, refreshKey]);

  const savedVideoIds = new Set(savedVideos.map((v) => v.videoId));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) return;
    const directId = extractYouTubeVideoId(trimmed);
    if (directId) {
      onWatchVideo({ id: directId, title: `YouTube Video (${directId})` });
      return;
    }
    onRecordSearch(trimmed);
    onUpdateQuery(trimmed);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-5 sm:p-6">
      <div className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Search YouTube</h1>
            <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
              Searching as {account.localLabel || account.displayName}
              {account.channelTitle ? ` (${account.channelTitle})` : ''}
            </p>
          </div>
          {initialQuery && (
            <a
              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(initialQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open results on youtube.com</span>
            </a>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap gap-2.5">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search videos, channels, or paste a YouTube URL..."
              aria-label="YouTube search query"
              className="h-10 w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] pr-3 pl-9 text-sm text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
            />
          </div>

          <select
            aria-label="Result type"
            value={type}
            onChange={(e) => setType(e.target.value as 'video' | 'channel' | 'playlist')}
            className="h-10 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 text-xs font-medium text-slate-800 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
          >
            <option value="video">Videos</option>
            <option value="channel">Channels</option>
            <option value="playlist">Playlists</option>
          </select>

          <select
            aria-label="Sort order"
            value={order}
            onChange={(e) => setOrder(e.target.value as 'relevance' | 'date' | 'viewCount' | 'rating')}
            className="h-10 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 text-xs font-medium text-slate-800 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
          >
            <option value="relevance">Relevance</option>
            <option value="date">Upload date</option>
            <option value="viewCount">View count</option>
            <option value="rating">Rating</option>
          </select>

          <button
            type="submit"
            className="h-10 rounded-lg bg-[#2F80D6] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#256BB8] whitespace-nowrap"
          >
            Search
          </button>
        </form>
      </div>

      {!accessToken ? (
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-6 text-center dark:border-[#1E2D45] dark:bg-[#141F30]">
          <KeyRound className="mx-auto h-8 w-8 text-[#2F80D6]" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            Google OAuth Token Needed for YouTube Search API
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-slate-600 dark:text-[#A8B6C8]">
            Connect or reconnect this Google account to run authenticated YouTube Data API v3 searches, or paste any YouTube video URL directly into the search bar to open it in the built-in Watch player.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onReconnect}
              className="rounded-lg bg-[#2F80D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256BB8]"
            >
              {account.isPreview ? 'Connect Google Account' : 'Reconnect Account'}
            </button>
            <button
              type="button"
              onClick={() => onWatchVideo({ id: 'M7lc1UVf-VE', title: 'YouTube Developers Live' })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Test Built-in Player</span>
            </button>
          </div>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 p-5 text-sm text-red-400"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-bold text-red-300">YouTube Search API Error</h2>
                {(error.code || error.reason) && (
                  <span className="rounded bg-red-500/20 px-2 py-0.5 font-mono text-[11px] text-red-300">
                    {error.code || error.reason}
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-red-200/90">{error.message}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {error.helpUrl && (
                  <a
                    href={error.helpUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80D6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256BB8]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Enable YouTube Data API v3 in Google Cloud</span>
                  </a>
                )}
                {(error.code === 'INSUFFICIENT_PERMISSIONS' ||
                  error.code === 'FORBIDDEN' ||
                  error.code === 'ACCESS_NOT_CONFIGURED') && (
                  <button
                    type="button"
                    onClick={onReconnect}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Reconnect Account</span>
                  </button>
                )}
                {initialQuery.trim() && (
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(initialQuery)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2D45] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-[#192638]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Search on youtube.com</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-64 animate-pulse rounded-xl border border-[#D5DFEC] bg-slate-200/50 dark:border-[#1E2D45] dark:bg-[#141F30]"
            />
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D5DFEC] p-10 text-center dark:border-[#1E2D45]">
          <p className="text-sm font-medium text-slate-700 dark:text-[#A8B6C8]">
            {initialQuery ? 'No results matched your search query.' : 'Enter a topic above to search YouTube.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {results.map((item) =>
            item.kind === 'channel' ? (
              <article
                key={item.id}
                className="flex flex-col rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-full object-cover"
                  />
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">YouTube Channel</p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-xs text-slate-600 dark:text-[#A8B6C8]">{item.description}</p>
                <button
                  type="button"
                  onClick={() => onOpenChannel(item.id, item.title)}
                  className="mt-auto pt-3 text-left text-xs font-semibold text-[#2F80D6] hover:underline"
                >
                  Browse channel uploads
                </button>
              </article>
            ) : (
              <VideoCard
                key={item.id}
                video={item}
                isSaved={savedVideoIds.has(item.id)}
                onWatch={(v) => onWatchVideo(v)}
                onSave={(v) => onSaveVideoItem(v)}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
};

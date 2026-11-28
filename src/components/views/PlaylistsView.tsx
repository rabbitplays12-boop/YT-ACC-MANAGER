import React, { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, ListVideo } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type { Account, SavedVideo, YouTubePlaylist, YouTubeVideoItem } from '../../types';
import { VideoCard } from '../VideoCard';

interface PlaylistsViewProps {
  account: Account;
  accessToken: string | null;
  initialPlaylistId?: string;
  savedVideos: SavedVideo[];
  refreshKey: number;
  onWatchVideo: (video: { id: string; title: string; channelTitle?: string; thumbnailUrl?: string }) => void;
  onSaveVideoItem: (video: YouTubeVideoItem) => void;
  onReconnect: () => void;
  onTokenExpired: () => void;
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({
  account,
  accessToken,
  initialPlaylistId,
  savedVideos,
  refreshKey,
  onWatchVideo,
  onSaveVideoItem,
  onReconnect,
  onTokenExpired,
}) => {
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<YouTubePlaylist | null>(null);
  const [items, setItems] = useState<YouTubeVideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!accessToken) {
      setPlaylists([]);
      setSelectedPlaylist(null);
      setItems([]);
      return;
    }

    setLoading(true);
    setError(null);
    api
      .getPlaylists(accessToken)
      .then((res) => {
        if (cancelled) return;
        setPlaylists(res.playlists);
        const match =
          (initialPlaylistId && res.playlists.find((p) => p.id === initialPlaylistId)) ||
          res.playlists[0] ||
          null;
        setSelectedPlaylist(match);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.code === 'TOKEN_EXPIRED') {
          onTokenExpired();
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load playlists.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [account.id, accessToken, refreshKey]);

  useEffect(() => {
    let cancelled = false;
    if (!accessToken || !selectedPlaylist) {
      setItems([]);
      return;
    }

    setLoadingItems(true);
    api
      .getPlaylistItems(accessToken, selectedPlaylist.id)
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingItems(false);
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, selectedPlaylist?.id]);

  const savedIds = new Set(savedVideos.map((v) => v.videoId));

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Playlists</h1>
          <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
            YouTube playlists owned by {account.channelTitle || account.localLabel || account.displayName}
          </p>
        </div>
        <a
          href="https://www.youtube.com/feed/playlists"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Open on youtube.com</span>
        </a>
      </div>

      {!accessToken ? (
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-8 text-center dark:border-[#1E2D45] dark:bg-[#141F30]">
          <KeyRound className="mx-auto h-8 w-8 text-[#2F80D6]" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            Connect Google Account to Load Playlists
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-[#A8B6C8]">
            Playlists are loaded directly from YouTube Data API v3 for the selected Google account.
          </p>
          <button
            type="button"
            onClick={onReconnect}
            className="mt-4 rounded-lg bg-[#2F80D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256BB8]"
          >
            {account.isPreview ? 'Connect Google Account' : 'Reconnect Session'}
          </button>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">{error}</div>
      ) : loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-[#D5DFEC] bg-slate-200/50 dark:border-[#1E2D45] dark:bg-[#141F30]" />
      ) : playlists.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D5DFEC] p-10 text-center dark:border-[#1E2D45]">
          <ListVideo className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700 dark:text-[#A8B6C8]">
            No playlists found on this account.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-4">
          <div className="space-y-2 lg:col-span-1">
            {playlists.map((pl) => {
              const active = selectedPlaylist?.id === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setSelectedPlaylist(pl)}
                  className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#2F80D6] bg-[#2F80D6]/12 dark:bg-[#192638]'
                      : 'border-[#D5DFEC] bg-white hover:border-[#2F80D6]/50 dark:border-[#1E2D45] dark:bg-[#141F30]'
                  }`}
                >
                  {pl.thumbnailUrl && (
                    <img
                      src={pl.thumbnailUrl}
                      alt={pl.title}
                      referrerPolicy="no-referrer"
                      className="h-12 w-16 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{pl.title}</p>
                    <p className="mt-0.5 text-[11px] tabular-nums text-slate-500 dark:text-[#A8B6C8]">
                      {pl.itemCount} videos · {pl.privacyStatus}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-3">
            {selectedPlaylist && (
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{selectedPlaylist.title}</h2>
                  {selectedPlaylist.description && (
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A8B6C8]">{selectedPlaylist.description}</p>
                  )}
                </div>
              </div>
            )}

            {loadingItems ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-56 animate-pulse rounded-xl border border-[#D5DFEC] bg-slate-200/50 dark:border-[#1E2D45] dark:bg-[#141F30]"
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                  <VideoCard
                    key={item.id}
                    video={item}
                    isSaved={savedIds.has(item.id)}
                    onWatch={(v) => onWatchVideo(v)}
                    onSave={(v) => onSaveVideoItem(v)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

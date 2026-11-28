import React, { useEffect, useState } from 'react';
import { ExternalLink, Film, Info, KeyRound, LayoutDashboard, Play, Tv2 } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type { Account, SavedVideo, YouTubeComment, YouTubeVideoItem } from '../../types';
import { formatCompactNumber, formatIsoDuration, formatRelativeDate, getInitials } from '../../utils/formatters';
import { VideoCard } from '../VideoCard';

interface ChannelTabProps {
  account: Account;
  accessToken: string | null;
  savedVideos: SavedVideo[];
  refreshKey: number;
  onWatchVideo: (video: { id: string; title: string; channelTitle?: string; thumbnailUrl?: string }) => void;
  onSaveVideoItem: (video: YouTubeVideoItem) => void;
  onReconnect: () => void;
  onTokenExpired: () => void;
}

export const ChannelView: React.FC<ChannelTabProps> = ({
  account,
  accessToken,
  savedVideos,
  refreshKey,
  onWatchVideo,
  onSaveVideoItem,
  onReconnect,
}) => {
  const [uploads, setUploads] = useState<YouTubeVideoItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!accessToken || !account.uploadsPlaylistId) {
      setUploads([]);
      return;
    }
    setLoading(true);
    api
      .getPlaylistItems(accessToken, account.uploadsPlaylistId)
      .then((res) => {
        if (!cancelled) setUploads(res.items.slice(0, 8));
      })
      .catch(() => {
        if (!cancelled) setUploads([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [account.id, account.uploadsPlaylistId, accessToken, refreshKey]);

  const savedIds = new Set(savedVideos.map((v) => v.videoId));

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-5 sm:p-6">
      <section className="overflow-hidden rounded-2xl border border-[#D5DFEC] bg-white dark:border-[#1E2D45] dark:bg-[#141F30]">
        <div className="h-32 w-full bg-gradient-to-r from-[#101A29] via-[#192638] to-[#2F80D6]/40" />
        <div className="flex flex-wrap items-end justify-between gap-4 px-6 pb-6">
          <div className="-mt-10 flex flex-wrap items-end gap-4">
            <div className="h-20 w-20 overflow-hidden rounded-full border-4 border-white bg-[#101A29] dark:border-[#141F30]">
              {account.channelThumbnail || account.avatarUrl ? (
                <img
                  src={account.channelThumbnail || account.avatarUrl}
                  alt={account.channelTitle || account.displayName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[#2F80D6]">
                  {getInitials(account.channelTitle || account.displayName)}
                </div>
              )}
            </div>
            <div className="pt-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {account.channelTitle || account.localLabel || account.displayName}
              </h1>
              <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
                {account.channelHandle || account.email} ·{' '}
                <span className="tabular-nums">{formatCompactNumber(account.subscriberCount)} subscribers</span> ·{' '}
                <span className="tabular-nums">{formatCompactNumber(account.videoCount)} videos</span> ·{' '}
                <span className="tabular-nums">{formatCompactNumber(account.viewCount)} views</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!accessToken && (
              <button
                type="button"
                onClick={onReconnect}
                className="rounded-lg bg-[#2F80D6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#256BB8]"
              >
                {account.isPreview ? 'Connect Google Account' : 'Reconnect'}
              </button>
            )}
            {account.channelId && !account.isPreview && (
              <a
                href={`https://www.youtube.com/channel/${encodeURIComponent(account.channelId)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-white dark:hover:bg-[#192638]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open Channel on YouTube</span>
              </a>
            )}
          </div>
        </div>

        {account.channelDescription && (
          <p className="border-t border-[#D5DFEC] px-6 py-4 text-xs leading-relaxed text-slate-600 dark:border-[#1E2D45] dark:text-[#A8B6C8]">
            {account.channelDescription}
          </p>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Tv2 className="h-4 w-4 text-[#2F80D6]" />
          <span>Channel Uploads</span>
        </h2>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-56 animate-pulse rounded-xl border border-[#D5DFEC] bg-slate-200/50 dark:border-[#1E2D45] dark:bg-[#141F30]"
              />
            ))}
          </div>
        ) : uploads.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5DFEC] p-8 text-center dark:border-[#1E2D45]">
            <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">
              {accessToken
                ? 'No uploaded videos found on this channel.'
                : 'Connect or reconnect a Google account with a YouTube channel to display its live uploads.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {uploads.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                isSaved={savedIds.has(v.id)}
                onWatch={(item) => onWatchVideo(item)}
                onSave={(item) => onSaveVideoItem(item)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const VideosView: React.FC<ChannelTabProps> = ({
  account,
  accessToken,
  refreshKey,
  onWatchVideo,
  onReconnect,
  onTokenExpired,
}) => {
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!accessToken || !account.uploadsPlaylistId) {
      setVideos([]);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getPlaylistItems(accessToken, account.uploadsPlaylistId)
      .then((res) => {
        if (!cancelled) setVideos(res.items);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.code === 'TOKEN_EXPIRED') {
          onTokenExpired();
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load channel videos.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [account.id, account.uploadsPlaylistId, accessToken, refreshKey]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Channel Videos</h1>
          <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
            Uploaded videos for {account.channelTitle || account.localLabel || account.displayName}
          </p>
        </div>
      </div>

      {!accessToken ? (
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-8 text-center dark:border-[#1E2D45] dark:bg-[#141F30]">
          <KeyRound className="mx-auto h-8 w-8 text-[#2F80D6]" />
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            Reconnect Google Account to Load Channel Uploads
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
        <div className="h-64 animate-pulse rounded-xl border border-[#D5DFEC] bg-slate-200/50 dark:border-[#1E2D45] dark:bg-[#141F30]" />
      ) : videos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D5DFEC] p-10 text-center dark:border-[#1E2D45]">
          <Film className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm text-slate-600 dark:text-[#A8B6C8]">
            No uploaded videos found on this channel.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#D5DFEC] bg-white dark:border-[#1E2D45] dark:bg-[#141F30]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5DFEC] bg-[#F4F7FB] text-slate-500 dark:border-[#1E2D45] dark:bg-[#192638] dark:text-[#A8B6C8]">
              <tr>
                <th className="px-4 py-3 font-semibold">Video</th>
                <th className="px-4 py-3 font-semibold">Visibility</th>
                <th className="px-4 py-3 text-right font-semibold">Views</th>
                <th className="px-4 py-3 text-right font-semibold">Likes</th>
                <th className="px-4 py-3 text-right font-semibold">Comments</th>
                <th className="px-4 py-3 text-right font-semibold">Duration</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DFEC] dark:divide-[#1E2D45]">
              {videos.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-[#192638]/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={v.thumbnailUrl}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        className="h-10 w-18 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0 max-w-md">
                        <p className="truncate font-semibold text-slate-900 dark:text-white">{v.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A8B6C8]">
                          {formatRelativeDate(v.publishedAt)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-600 dark:text-[#A8B6C8]">
                    {v.privacyStatus || 'public'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatCompactNumber(v.viewCount)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatCompactNumber(v.likeCount)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatCompactNumber(v.commentCount)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-[#A8B6C8]">
                    {formatIsoDuration(v.durationIso) || '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(v)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2F80D6] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#256BB8]"
                    >
                      <Play className="h-3 w-3" />
                      <span>Watch</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const StudioView: React.FC<ChannelTabProps> = ({
  account,
  accessToken,
  refreshKey,
  onWatchVideo,
  onReconnect,
  onTokenExpired,
}) => {
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [recentComments, setRecentComments] = useState<YouTubeComment[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!accessToken || !account.channelId) {
      setVideos([]);
      setRecentComments([]);
      return;
    }
    setLoading(true);
    api
      .getStudioOverview(accessToken, account.channelId, account.uploadsPlaylistId)
      .then((res) => {
        if (!cancelled) {
          setVideos(res.videos);
          setRecentComments(res.recentComments);
        }
      })
      .catch((err) => {
        if (err instanceof ApiError && err.code === 'TOKEN_EXPIRED') {
          onTokenExpired();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [account.id, account.channelId, account.uploadsPlaylistId, accessToken, refreshKey]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <LayoutDashboard className="h-5 w-5 text-[#2F80D6]" />
            <span>YouTube Studio Overview</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
            Creator metrics and recent channel activity for {account.channelTitle || account.localLabel || account.displayName}
          </p>
        </div>

        <a
          href={
            account.channelId && !account.isPreview
              ? `https://studio.youtube.com/channel/${encodeURIComponent(account.channelId)}`
              : 'https://studio.youtube.com'
          }
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256BB8]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Open YouTube Studio</span>
        </a>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-[#2F80D6]/30 bg-[#2F80D6]/10 p-4 text-xs text-slate-700 dark:text-[#A8B6C8]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2F80D6]" />
        <p className="leading-relaxed">
          YouTube Studio&apos;s full creator console (`studio.youtube.com`) cannot be embedded inside a third-party web frame. YT Control Center surfaces your channel&apos;s live YouTube Data API subscriber/view totals, latest upload metrics, and recent comments here, with direct launch links to <span className="font-semibold text-slate-900 dark:text-white">studio.youtube.com</span>.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">Subscribers</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatCompactNumber(account.subscriberCount)}
          </p>
        </div>
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">Total Channel Views</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatCompactNumber(account.viewCount)}
          </p>
        </div>
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">Published Videos</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatCompactNumber(account.videoCount)}
          </p>
        </div>
      </section>

      {!accessToken ? (
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-8 text-center dark:border-[#1E2D45] dark:bg-[#141F30]">
          <KeyRound className="mx-auto h-8 w-8 text-[#2F80D6]" />
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            Connect Google Account for Live Studio Metrics
          </p>
          <button
            type="button"
            onClick={onReconnect}
            className="mt-4 rounded-lg bg-[#2F80D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256BB8]"
          >
            {account.isPreview ? 'Connect Google Account' : 'Reconnect Session'}
          </button>
        </div>
      ) : loading ? (
        <div className="h-56 animate-pulse rounded-xl border border-[#D5DFEC] bg-slate-200/50 dark:border-[#1E2D45] dark:bg-[#141F30]" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-[#D5DFEC] bg-white p-5 lg:col-span-2 dark:border-[#1E2D45] dark:bg-[#141F30]">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Latest Upload Performance</h2>
            {videos.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-[#A8B6C8]">No uploads found for this channel.</p>
            ) : (
              <div className="mt-3 divide-y divide-[#D5DFEC] dark:divide-[#1E2D45]">
                {videos.slice(0, 8).map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={v.thumbnailUrl}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        className="h-10 w-16 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onWatchVideo(v)}
                          className="truncate text-left text-xs font-semibold text-slate-900 hover:text-[#2F80D6] dark:text-white"
                        >
                          {v.title}
                        </button>
                        <p className="text-[11px] tabular-nums text-slate-500 dark:text-[#A8B6C8]">
                          {formatCompactNumber(v.viewCount)} views · {formatCompactNumber(v.likeCount)} likes ·{' '}
                          {formatCompactNumber(v.commentCount)} comments
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Channel Comments</h2>
            {recentComments.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-[#A8B6C8]">No recent comments loaded.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#D5DFEC] dark:divide-[#1E2D45]">
                {recentComments.map((c) => (
                  <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">{c.authorDisplayName}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-[#A8B6C8]">{c.textDisplay}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

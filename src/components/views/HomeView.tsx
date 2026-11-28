import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Clock,
  ExternalLink,
  Film,
  KeyRound,
  LayoutDashboard,
  ListVideo,
  MessageSquareText,
  Play,
  RefreshCw,
  Search,
  Tv2,
  UserCheck,
} from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type {
  Account,
  ActivityItem,
  CommentDraft,
  SavedVideo,
  WorkspaceRoute,
  YouTubeSubscription,
  YouTubeVideoItem,
} from '../../types';
import { formatCompactNumber, formatRelativeDate } from '../../utils/formatters';
import { VideoCard } from '../VideoCard';

interface HomeViewProps {
  account: Account;
  allAccounts: Account[];
  accessToken: string | null;
  savedVideos: SavedVideo[];
  commentDrafts: CommentDraft[];
  activity: ActivityItem[];
  refreshKey: number;
  onNavigate: (route: WorkspaceRoute, title?: string) => void;
  onWatchVideo: (video: { id: string; title: string; channelTitle?: string; thumbnailUrl?: string }) => void;
  onSaveVideoItem: (video: YouTubeVideoItem) => void;
  onReconnect: () => void;
  onTokenExpired: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  account,
  allAccounts,
  accessToken,
  savedVideos,
  commentDrafts,
  activity,
  refreshKey,
  onNavigate,
  onWatchVideo,
  onSaveVideoItem,
  onReconnect,
  onTokenExpired,
}) => {
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<YouTubeSubscription[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quickUrl, setQuickUrl] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!accessToken) {
      setVideos([]);
      setSubscriptions([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    api
      .getYouTubeHome(accessToken)
      .then((res) => {
        if (!cancelled) {
          setVideos(res.videos);
          setSubscriptions(res.subscriptions);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.code === 'TOKEN_EXPIRED') {
          onTokenExpired();
        } else {
          setError(err instanceof Error ? err.message : 'Could not load YouTube home feed.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [account.id, accessToken, refreshKey]);

  const savedVideoIds = new Set(savedVideos.map((v) => v.videoId));
  const totalChannels = allAccounts.filter((a) => Boolean(a.channelId)).length;

  const handleQuickOpen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickUrl.trim()) return;
    onNavigate({ section: 'search', query: quickUrl.trim() });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-5 sm:p-6">
      {/* Top KPI Row */}
      <section aria-label="Workspace Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <p className="text-xs font-medium text-slate-500 dark:text-[#A8B6C8]">Connected Accounts</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {allAccounts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B6C8]">
            {totalChannels} linked YouTube {totalChannels === 1 ? 'channel' : 'channels'}
          </p>
        </div>

        <div className="rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <p className="text-xs font-medium text-slate-500 dark:text-[#A8B6C8]">Active Channel</p>
          <p className="mt-1.5 truncate text-lg font-bold text-slate-900 dark:text-white">
            {account.channelTitle || account.localLabel || account.displayName}
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-[#A8B6C8]">
            {formatCompactNumber(account.subscriberCount)} subscribers · {formatCompactNumber(account.videoCount)} videos
          </p>
        </div>

        <div className="rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <p className="text-xs font-medium text-slate-500 dark:text-[#A8B6C8]">Saved Videos</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {savedVideos.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ section: 'saved' })}
            className="mt-1 text-xs font-semibold text-[#2F80D6] hover:underline"
          >
            Open saved library
          </button>
        </div>

        <div className="rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <p className="text-xs font-medium text-slate-500 dark:text-[#A8B6C8]">Comment Drafts</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {commentDrafts.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ section: 'saved' })}
            className="mt-1 text-xs font-semibold text-[#2F80D6] hover:underline"
          >
            Manage comment drafts
          </button>
        </div>
      </section>

      {/* Account Controls & Quick Launch + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 lg:col-span-2 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {account.avatarUrl && (
                <img
                  src={account.avatarUrl}
                  alt={account.localLabel || account.displayName}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-full border border-[#D5DFEC] object-cover dark:border-[#1E2D45]"
                />
              )}
              <div>
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                  {account.localLabel || account.displayName}
                </h1>
                <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
                  {account.email} {account.channelHandle ? `· ${account.channelHandle}` : ''}
                </p>
              </div>
            </div>

            {!accessToken && (
              <button
                type="button"
                onClick={onReconnect}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2F80D6] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#256BB8] whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{account.isPreview ? 'Connect Real Google Account' : 'Reconnect Google Session'}</span>
              </button>
            )}
          </div>

          <form onSubmit={handleQuickOpen} className="mt-5 flex gap-2">
            <input
              type="text"
              value={quickUrl}
              onChange={(e) => setQuickUrl(e.target.value)}
              placeholder={`Search YouTube as ${account.localLabel || account.displayName}...`}
              aria-label="Quick search YouTube for active account"
              className="h-10 flex-1 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white dark:placeholder:text-[#A8B6C8]/70"
            />
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2F80D6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#256BB8] whitespace-nowrap"
            >
              <Search className="h-4 w-4" />
              <span>Search</span>
            </button>
          </form>

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { label: 'Subscriptions', section: 'subscriptions' as const, icon: UserCheck },
              { label: 'Playlists', section: 'playlists' as const, icon: ListVideo },
              { label: 'Channel Page', section: 'channel' as const, icon: Tv2 },
              { label: 'Uploads', section: 'videos' as const, icon: Film },
              { label: 'Studio Overview', section: 'studio' as const, icon: LayoutDashboard },
              { label: 'Watch History', section: 'history' as const, icon: Clock },
              { label: 'Saved Videos', section: 'saved' as const, icon: Bookmark },
              { label: 'Comment Drafts', section: 'saved' as const, icon: MessageSquareText },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate({ section: item.section })}
                  className="flex items-center gap-2 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 py-2.5 text-left text-xs font-semibold text-slate-800 transition-colors hover:border-[#2F80D6] hover:text-[#2F80D6] dark:border-[#1E2D45] dark:bg-[#192638] dark:text-white dark:hover:border-[#2F80D6]"
                >
                  <Icon className="h-4 w-4 shrink-0 text-[#2F80D6]" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent Activity */}
        <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Workspace Activity</h2>
          {activity.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500 dark:text-[#A8B6C8]">
              Account switches, saved videos, and watch history updates will appear here.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#D5DFEC] dark:divide-[#1E2D45]">
              {activity.slice(0, 6).map((item) => (
                <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">{item.action}</span>
                    <span className="shrink-0 tabular-nums text-slate-400 dark:text-[#A8B6C8]/75">
                      {formatRelativeDate(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-[#A8B6C8]">
                    {item.accountName} · {item.detail}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Live YouTube Feed OR Saved Videos Spotlight */}
      {accessToken ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">YouTube Home Feed</h2>
            {subscriptions.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate({ section: 'subscriptions' })}
                className="text-xs font-semibold text-[#2F80D6] hover:underline"
              >
                View all {subscriptions.length}+ subscriptions
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-64 animate-pulse rounded-xl border border-[#D5DFEC] bg-slate-200/50 dark:border-[#1E2D45] dark:bg-[#141F30]"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {videos.map((v) => (
                <VideoCard
                  key={v.id}
                  video={v}
                  isSaved={savedVideoIds.has(v.id)}
                  onWatch={(item) => onWatchVideo(item)}
                  onSave={(item) => onSaveVideoItem(item)}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {account.isPreview ? 'Account Saved Videos & Watch Launcher' : 'Session Reconnect Required for Live YouTube Feed'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A8B6C8]">
                {account.isPreview
                  ? 'Preview workspaces persist your saved videos, notes, drafts, and embedded YouTube playback in workspace storage. Connect a real Google account for live YouTube Data API feeds.'
                  : 'OAuth tokens stay strictly in memory for security. Click Reconnect to refresh live YouTube Data API feeds, or launch any saved video below.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onReconnect}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80D6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#256BB8] whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{account.isPreview ? 'Connect Google Account' : 'Reconnect Session'}</span>
              </button>
              <a
                href="https://www.youtube.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open youtube.com</span>
              </a>
            </div>
          </div>

          {savedVideos.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {savedVideos.map((sv) => (
                <article
                  key={sv.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#D5DFEC] bg-white dark:border-[#1E2D45] dark:bg-[#141F30]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onWatchVideo({
                        id: sv.videoId,
                        title: sv.title,
                        channelTitle: sv.channelTitle,
                        thumbnailUrl: sv.thumbnailUrl,
                      })
                    }
                    className="relative aspect-video w-full overflow-hidden bg-[#0B111B]"
                  >
                    <img
                      src={sv.thumbnailUrl || `https://i.ytimg.com/vi/${sv.videoId}/hqdefault.jpg`}
                      alt={sv.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="line-clamp-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {sv.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B6C8]">
                      {sv.channelTitle || 'YouTube'} · {sv.folder}
                    </p>
                    {sv.notes && (
                      <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-[#A8B6C8]/90">
                        {sv.notes}
                      </p>
                    )}
                    <div className="mt-auto pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          onWatchVideo({
                            id: sv.videoId,
                            title: sv.title,
                            channelTitle: sv.channelTitle,
                            thumbnailUrl: sv.thumbnailUrl,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80D6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256BB8]"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Watch in Player</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#D5DFEC] p-8 text-center dark:border-[#1E2D45]">
              <p className="text-sm font-semibold text-slate-800 dark:text-white">
                No saved videos in this account yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B6C8]">
                Paste any YouTube video URL in the top address bar or open Saved & Drafts to save and watch videos.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, UserCheck } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type { Account, YouTubeSubscription } from '../../types';

interface SubscriptionsViewProps {
  account: Account;
  accessToken: string | null;
  refreshKey: number;
  onBrowseChannelVideos: (channelId: string, channelTitle: string) => void;
  onReconnect: () => void;
  onTokenExpired: () => void;
}

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  account,
  accessToken,
  refreshKey,
  onBrowseChannelVideos,
  onReconnect,
  onTokenExpired,
}) => {
  const [subs, setSubs] = useState<YouTubeSubscription[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!accessToken) {
      setSubs([]);
      return;
    }

    setLoading(true);
    setError(null);
    api
      .getSubscriptions(accessToken)
      .then((res) => {
        if (!cancelled) setSubs(res.subscriptions);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.code === 'TOKEN_EXPIRED') {
          onTokenExpired();
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load subscriptions.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [account.id, accessToken, refreshKey]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Subscriptions</h1>
          <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
            YouTube channels followed by {account.localLabel || account.displayName}
          </p>
        </div>
        <a
          href="https://www.youtube.com/feed/subscriptions"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Open Subscriptions Feed</span>
        </a>
      </div>

      {!accessToken ? (
        <div className="rounded-xl border border-[#D5DFEC] bg-white p-8 text-center dark:border-[#1E2D45] dark:bg-[#141F30]">
          <KeyRound className="mx-auto h-8 w-8 text-[#2F80D6]" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            Connect Google Account to View Subscriptions
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-[#A8B6C8]">
            Your subscription list is fetched privately using your official Google OAuth session.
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-xl border border-[#D5DFEC] bg-slate-200/50 dark:border-[#1E2D45] dark:bg-[#141F30]"
            />
          ))}
        </div>
      ) : subs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D5DFEC] p-10 text-center dark:border-[#1E2D45]">
          <UserCheck className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700 dark:text-[#A8B6C8]">
            No public or accessible subscriptions found for this account.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subs.map((sub) => (
            <article
              key={sub.id}
              className="flex flex-col rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]"
            >
              <div className="flex items-center gap-3">
                <img
                  src={sub.thumbnailUrl}
                  alt={sub.title}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 shrink-0 rounded-full object-cover"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{sub.title}</h2>
                  <p className="text-xs tabular-nums text-slate-500 dark:text-[#A8B6C8]">
                    {sub.totalItemCount ?? 0} videos
                    {sub.newItemCount ? ` · ${sub.newItemCount} new` : ''}
                  </p>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 text-xs text-slate-600 dark:text-[#A8B6C8]">{sub.description}</p>
              <div className="mt-auto flex items-center justify-between pt-3">
                <button
                  type="button"
                  onClick={() => onBrowseChannelVideos(sub.channelId, sub.title)}
                  className="rounded-lg bg-[#2F80D6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256BB8]"
                >
                  Browse Videos
                </button>
                <a
                  href={`https://www.youtube.com/channel/${encodeURIComponent(sub.channelId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-slate-500 hover:text-[#2F80D6] dark:text-[#A8B6C8]"
                >
                  youtube.com
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

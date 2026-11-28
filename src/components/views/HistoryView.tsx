import React, { useState } from 'react';
import { Clock, ExternalLink, Info, Play, Search, Trash2 } from 'lucide-react';
import type { Account, WatchHistoryItem } from '../../types';
import { formatRelativeDate } from '../../utils/formatters';

interface HistoryViewProps {
  account: Account;
  history: WatchHistoryItem[];
  onWatchVideo: (video: { id: string; title: string; channelTitle?: string; thumbnailUrl?: string }) => void;
  onRunSearch: (query: string) => void;
  onRequestClearHistory: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  account,
  history,
  onWatchVideo,
  onRunSearch,
  onRequestClearHistory,
}) => {
  const [filter, setFilter] = useState('');

  const filtered = history.filter((item) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Workspace Watch & Search History</h1>
          <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
            Isolated activity recorded for {account.localLabel || account.displayName} in workspace storage
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="https://www.youtube.com/feed/history"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>YouTube.com History</span>
          </a>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onRequestClearHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear History</span>
            </button>
          )}
        </div>
      </div>

      {/* Transparent API note */}
      <div className="flex items-start gap-3 rounded-xl border border-[#2F80D6]/30 bg-[#2F80D6]/10 p-4 text-xs text-slate-700 dark:text-[#A8B6C8]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2F80D6]" />
        <p className="leading-relaxed">
          YouTube Data API v3 restricts programmatic access to your private Google Account watch-history playlist. YT Control Center tracks every video opened and search run inside this account&apos;s workspace database, and provides the direct link above for your full <span className="font-semibold text-slate-900 dark:text-white">youtube.com/feed/history</span>.
        </p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter account history..."
          aria-label="Filter account history"
          className="h-10 w-full rounded-lg border border-[#D5DFEC] bg-white pr-3 pl-9 text-sm text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#141F30] dark:text-white"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D5DFEC] p-10 text-center dark:border-[#1E2D45]">
          <Clock className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700 dark:text-[#A8B6C8]">
            {history.length === 0
              ? 'No videos watched or searches logged for this account yet.'
              : 'No history entries match your filter.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#D5DFEC] overflow-hidden rounded-xl border border-[#D5DFEC] bg-white dark:divide-[#1E2D45] dark:border-[#1E2D45] dark:bg-[#141F30]">
          {filtered.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-4 p-3.5 sm:flex-nowrap">
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                {item.thumbnailUrl ? (
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="h-14 w-24 shrink-0 rounded-lg bg-[#0B111B] object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-lg bg-[#192638] text-[#2F80D6]">
                    <Search className="h-5 w-5" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-[#A8B6C8]">
                    {item.itemType.toUpperCase()} {item.subtitle ? `· ${item.subtitle}` : ''} ·{' '}
                    <span className="tabular-nums">{formatRelativeDate(item.visitedAt)}</span>
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {item.itemType === 'video' ? (
                  <button
                    type="button"
                    onClick={() =>
                      onWatchVideo({
                        id: item.itemId,
                        title: item.title,
                        channelTitle: item.subtitle,
                        thumbnailUrl: item.thumbnailUrl,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80D6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256BB8]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Rewatch</span>
                  </button>
                ) : item.itemType === 'search' ? (
                  <button
                    type="button"
                    onClick={() => onRunSearch(item.itemId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-white dark:hover:bg-[#192638]"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Search Again</span>
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

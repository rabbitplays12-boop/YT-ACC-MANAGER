import React from 'react';
import { Bookmark, ExternalLink, Play } from 'lucide-react';
import type { YouTubeVideoItem } from '../types';
import { formatCompactNumber, formatIsoDuration, formatRelativeDate } from '../utils/formatters';

interface VideoCardProps {
  video: YouTubeVideoItem;
  onWatch: (video: YouTubeVideoItem) => void;
  onSave?: (video: YouTubeVideoItem) => void;
  isSaved?: boolean;
}

export const VideoCard: React.FC<VideoCardProps> = ({ video, onWatch, onSave, isSaved = false }) => {
  const duration = formatIsoDuration(video.durationIso);
  const views = video.viewCount !== undefined ? `${formatCompactNumber(video.viewCount)} views` : null;
  const age = formatRelativeDate(video.publishedAt);

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[#D5DFEC] bg-white transition-colors hover:border-[#2F80D6]/60 dark:border-[#1E2D45] dark:bg-[#141F30]">
      <button
        type="button"
        onClick={() => onWatch(video)}
        className="relative aspect-video w-full overflow-hidden bg-[#0B111B] text-left"
        aria-label={`Watch ${video.title}`}
      >
        {video.thumbnailUrl ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#A8B6C8]">
            <Play className="h-8 w-8" />
          </div>
        )}
        {duration && (
          <span className="absolute right-2 bottom-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums">
            {duration}
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col p-3.5">
        <button
          type="button"
          onClick={() => onWatch(video)}
          className="line-clamp-2 text-left text-sm font-semibold leading-snug text-slate-900 transition-colors hover:text-[#2F80D6] dark:text-white dark:hover:text-[#2F80D6]"
        >
          {video.title}
        </button>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-[#A8B6C8]">
          <span className="truncate font-medium">{video.channelTitle}</span>
          {views && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{views}</span>
            </>
          )}
          {age && (
            <>
              <span aria-hidden="true">·</span>
              <span>{age}</span>
            </>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <button
            type="button"
            onClick={() => onWatch(video)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80D6] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#256BB8] whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Watch</span>
          </button>

          <div className="flex items-center gap-1">
            {onSave && (
              <button
                type="button"
                onClick={() => onSave(video)}
                aria-label={isSaved ? `Saved ${video.title}` : `Save ${video.title}`}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isSaved
                    ? 'border-[#2F80D6]/50 bg-[#2F80D6]/15 text-[#2F80D6]'
                    : 'border-[#D5DFEC] text-slate-600 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                <span>{isSaved ? 'Saved' : 'Save'}</span>
              </button>
            )}
            <a
              href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${video.title} on YouTube`}
              className="rounded-lg border border-[#D5DFEC] p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
};

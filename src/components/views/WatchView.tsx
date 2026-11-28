import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  MessageSquarePlus,
  ThumbsUp,
} from 'lucide-react';
import { api } from '../../services/api';
import type {
  Account,
  CommentDraft,
  SavedVideo,
  YouTubeComment,
  YouTubeVideoItem,
} from '../../types';
import { formatCompactNumber, formatRelativeDate } from '../../utils/formatters';
import { buildCanonicalYouTubeUrl } from '../../utils/youtubeUrl';

interface WatchViewProps {
  account: Account;
  videoId: string;
  initialTitle?: string;
  accessToken: string | null;
  savedVideos: SavedVideo[];
  commentDrafts: CommentDraft[];
  refreshKey: number;
  onSaveVideo: (payload: {
    url: string;
    title: string;
    channelTitle: string;
    thumbnailUrl: string;
    folder: string;
    notes: string;
  }) => Promise<void>;
  onCreateDraft: (payload: {
    videoId: string;
    videoTitle: string;
    videoUrl: string;
    category: string;
    content: string;
  }) => Promise<void>;
  onUpdateTitle: (title: string) => void;
}

export const WatchView: React.FC<WatchViewProps> = ({
  account,
  videoId,
  initialTitle,
  accessToken,
  savedVideos,
  commentDrafts,
  refreshKey,
  onSaveVideo,
  onCreateDraft,
  onUpdateTitle,
}) => {
  const [video, setVideo] = useState<YouTubeVideoItem | null>(null);
  const [comments, setComments] = useState<YouTubeComment[]>([]);
  const [loading, setLoading] = useState(true);

  const [folder, setFolder] = useState('Research');
  const [notes, setNotes] = useState('');
  const [savingVideo, setSavingVideo] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [draftCategory, setDraftCategory] = useState('Feedback');
  const [draftContent, setDraftContent] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftFeedback, setDraftFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const canonicalUrl = buildCanonicalYouTubeUrl(videoId);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getVideoDetail(videoId, accessToken)
      .then((res) => {
        if (!cancelled) {
          setVideo(res.video);
          setComments(res.comments);
          if (res.video.title && res.video.title !== initialTitle) {
            onUpdateTitle(res.video.title);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVideo({
            id: videoId,
            title: initialTitle || `YouTube Video (${videoId})`,
            description: '',
            channelId: '',
            channelTitle: 'YouTube',
            publishedAt: '',
            thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [videoId, accessToken, refreshKey]);

  const existingSaved = savedVideos.find((v) => v.videoId === videoId);
  const videoDrafts = commentDrafts.filter((d) => d.videoId === videoId);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVideo(true);
    setSaveFeedback(null);
    try {
      await onSaveVideo({
        url: canonicalUrl,
        title: video?.title || initialTitle || `YouTube Video (${videoId})`,
        channelTitle: video?.channelTitle || 'YouTube',
        thumbnailUrl: video?.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        folder,
        notes,
      });
      setNotes('');
      setSaveFeedback('Saved to account library.');
    } finally {
      setSavingVideo(false);
    }
  };

  const handleDraftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftContent.trim()) return;
    setSavingDraft(true);
    setDraftFeedback(null);
    try {
      await onCreateDraft({
        videoId,
        videoTitle: video?.title || initialTitle || `YouTube Video (${videoId})`,
        videoUrl: canonicalUrl,
        category: draftCategory,
        content: draftContent,
      });
      setDraftContent('');
      setDraftFeedback('Comment draft saved.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="mx-auto max-w-7xl p-5 sm:p-6">
      <div className="grid gap-6 xl:grid-cols-3">
        {/* Left 2 Columns: Player + Video Details + Comments */}
        <div className="space-y-5 xl:col-span-2">
          <div className="overflow-hidden rounded-xl border border-[#D5DFEC] bg-black dark:border-[#1E2D45]">
            <div className="aspect-video w-full">
              <iframe
                title={video?.title || `YouTube player ${videoId}`}
                src={`https://www.youtube.com/embed/${encodeURIComponent(videoId)}?rel=0`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                  {loading ? 'Loading video metadata...' : video?.title || `YouTube Video (${videoId})`}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-[#A8B6C8]">
                  <span className="font-semibold text-slate-800 dark:text-white">
                    {video?.channelTitle || 'YouTube'}
                  </span>
                  {video?.viewCount !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatCompactNumber(video.viewCount)} views</span>
                    </>
                  )}
                  {video?.likeCount !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <ThumbsUp className="h-3 w-3" />
                        {formatCompactNumber(video.likeCount)}
                      </span>
                    </>
                  )}
                  {video?.publishedAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(video.publishedAt)}</span>
                    </>
                  )}
                </div>
              </div>

              <a
                href={canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open on youtube.com</span>
              </a>
            </div>

            {video?.description && (
              <p className="mt-4 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#F4F7FB] p-3 text-xs leading-relaxed text-slate-700 dark:bg-[#0B111B] dark:text-[#A8B6C8]">
                {video.description}
              </p>
            )}
          </div>

          {/* Video Comments from YouTube Data API */}
          <div className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              YouTube Comments {comments.length > 0 ? `(${comments.length})` : ''}
            </h2>
            {comments.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-[#A8B6C8]">
                {accessToken
                  ? 'No public comments loaded for this video (or comments are disabled).'
                  : 'Connect or reconnect a Google account to read live comments via YouTube Data API.'}
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#D5DFEC] dark:divide-[#1E2D45]">
                {comments.map((comment) => (
                  <li key={comment.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    {comment.authorProfileImageUrl && (
                      <img
                        src={comment.authorProfileImageUrl}
                        alt={comment.authorDisplayName}
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {comment.authorDisplayName}
                        </span>
                        <span className="text-slate-400 dark:text-[#A8B6C8]/70">
                          {formatRelativeDate(comment.publishedAt)}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-[#A8B6C8]">
                        {comment.textDisplay}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right Column: Account-Specific Save Video + Comment Drafts */}
        <div className="space-y-5">
          {/* Save Video & Personal Note */}
          <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Bookmark className="h-4 w-4 text-[#2F80D6]" />
                <span>Save for {account.localLabel || account.displayName}</span>
              </h2>
              {existingSaved && (
                <span className="text-xs font-semibold text-emerald-500">In Library</span>
              )}
            </div>

            <form onSubmit={handleSave} className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                  Folder
                </label>
                <select
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
                >
                  <option value="Research">Research</option>
                  <option value="Inspiration">Inspiration</option>
                  <option value="Watch Later">Watch Later</option>
                  <option value="Competitors">Competitors</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                  Personal Note
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Timestamps, hooks, production notes..."
                  className="w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] p-2.5 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={savingVideo}
                className="w-full rounded-lg bg-[#2F80D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256BB8] disabled:opacity-60"
              >
                {savingVideo ? 'Saving...' : 'Save Video & Note'}
              </button>
              {saveFeedback && (
                <p className="text-xs font-medium text-emerald-500">{saveFeedback}</p>
              )}
            </form>
          </section>

          {/* Comment Draft Composer */}
          <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <MessageSquarePlus className="h-4 w-4 text-[#2F80D6]" />
              <span>Comment Draft</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B6C8]">
              Save a draft for manual posting on youtube.com.
            </p>

            <form onSubmit={handleDraftSubmit} className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                  Category
                </label>
                <select
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
                >
                  <option value="Feedback">Feedback</option>
                  <option value="Question">Question</option>
                  <option value="Pinned Reply">Pinned Reply</option>
                  <option value="Collaboration">Collaboration</option>
                  <option value="General">General</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                  Draft Text
                </label>
                <textarea
                  rows={4}
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  placeholder="Write your comment draft here..."
                  className="w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] p-2.5 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={savingDraft || !draftContent.trim()}
                className="w-full rounded-lg bg-[#2F80D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256BB8] disabled:opacity-60"
              >
                {savingDraft ? 'Saving Draft...' : 'Save Comment Draft'}
              </button>
              {draftFeedback && (
                <p className="text-xs font-medium text-emerald-500">{draftFeedback}</p>
              )}
            </form>

            {videoDrafts.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-[#D5DFEC] pt-4 dark:border-[#1E2D45]">
                <p className="text-xs font-semibold text-slate-700 dark:text-white">
                  Saved Drafts for This Video ({videoDrafts.length})
                </p>
                {videoDrafts.map((draft) => (
                  <div
                    key={draft.id}
                    className="rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] p-2.5 dark:border-[#1E2D45] dark:bg-[#192638]"
                  >
                    <p className="text-xs text-slate-800 dark:text-white">{draft.content}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-[#A8B6C8]">
                      <span>
                        {draft.category} · {draft.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(draft.id, draft.content)}
                        className="inline-flex items-center gap-1 font-semibold text-[#2F80D6] hover:underline"
                      >
                        {copiedId === draft.id ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

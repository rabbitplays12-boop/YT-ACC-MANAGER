import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  MessageSquareText,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../../services/api';
import type { Account, CommentDraft, CommentDraftStatus, SavedVideo } from '../../types';
import { formatRelativeDate } from '../../utils/formatters';
import { extractYouTubeVideoId } from '../../utils/youtubeUrl';

interface SavedDraftsViewProps {
  account: Account;
  savedVideos: SavedVideo[];
  commentDrafts: CommentDraft[];
  onWatchVideo: (video: { id: string; title: string; channelTitle?: string; thumbnailUrl?: string }) => void;
  onSaveVideo: (payload: {
    url: string;
    title: string;
    channelTitle: string;
    thumbnailUrl: string;
    folder: string;
    notes: string;
  }) => Promise<void>;
  onUpdateSavedVideo: (videoRowId: string, patch: { folder?: string; notes?: string }) => Promise<void>;
  onDeleteSavedVideo: (videoRowId: string) => void;
  onCreateDraft: (payload: {
    videoId?: string;
    videoTitle?: string;
    videoUrl?: string;
    category: string;
    content: string;
  }) => Promise<void>;
  onUpdateDraft: (draftId: string, patch: { content?: string; status?: CommentDraftStatus; category?: string }) => Promise<void>;
  onDeleteDraft: (draftId: string) => void;
}

export const SavedDraftsView: React.FC<SavedDraftsViewProps> = ({
  account,
  savedVideos,
  commentDrafts,
  onWatchVideo,
  onSaveVideo,
  onUpdateSavedVideo,
  onDeleteSavedVideo,
  onCreateDraft,
  onUpdateDraft,
  onDeleteDraft,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [folderInput, setFolderInput] = useState('Research');
  const [notesInput, setNotesInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [savingVideo, setSavingVideo] = useState(false);

  const [folderFilter, setFolderFilter] = useState('All');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  // Draft form
  const [draftVideoUrl, setDraftVideoUrl] = useState('');
  const [draftCategory, setDraftCategory] = useState('Feedback');
  const [draftText, setDraftText] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const trimmed = urlInput.trim();
    const videoId = extractYouTubeVideoId(trimmed);
    if (!videoId) {
      setUrlError('Enter a valid YouTube video URL (youtube.com/watch?v=..., youtu.be/..., or Shorts URL).');
      return;
    }

    setSavingVideo(true);
    try {
      const meta = await api.lookupYouTubeOembed(trimmed).catch(() => ({
        videoId,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        title: `YouTube Video (${videoId})`,
        channelTitle: 'YouTube',
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      }));
      await onSaveVideo({
        url: meta.url,
        title: meta.title,
        channelTitle: meta.channelTitle,
        thumbnailUrl: meta.thumbnailUrl,
        folder: folderInput,
        notes: notesInput,
      });
      setUrlInput('');
      setNotesInput('');
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Failed to save video.');
    } finally {
      setSavingVideo(false);
    }
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setDraftError(null);
    if (!draftText.trim()) {
      setDraftError('Comment draft text cannot be empty.');
      return;
    }

    setSavingDraft(true);
    try {
      let videoId = '';
      let videoTitle = '';
      let videoUrl = draftVideoUrl.trim();
      if (videoUrl) {
        const parsedId = extractYouTubeVideoId(videoUrl);
        if (!parsedId) {
          setDraftError('Linked video URL is not a valid YouTube URL.');
          setSavingDraft(false);
          return;
        }
        videoId = parsedId;
        const meta = await api.lookupYouTubeOembed(videoUrl).catch(() => null);
        videoTitle = meta?.title ?? `YouTube Video (${parsedId})`;
        videoUrl = meta?.url ?? `https://www.youtube.com/watch?v=${parsedId}`;
      }

      await onCreateDraft({
        videoId,
        videoTitle,
        videoUrl,
        category: draftCategory,
        content: draftText,
      });
      setDraftVideoUrl('');
      setDraftText('');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const folders = ['All', ...Array.from(new Set(savedVideos.map((v) => v.folder)))];
  const visibleVideos =
    folderFilter === 'All' ? savedVideos : savedVideos.filter((v) => v.folder === folderFilter);

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-5 sm:p-6">
      <div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Saved Videos & Comment Drafts — {account.localLabel || account.displayName}
        </h1>
        <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
          All saved links, personal notes, and manual comment drafts are isolated to this account in persistent storage.
        </p>
      </div>

      {/* Section 1: Save Video Form + Library */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Bookmark className="h-4 w-4 text-[#2F80D6]" />
            <span>Save Video Link</span>
          </h2>
          <form onSubmit={handleAddVideo} className="mt-4 space-y-3">
            <div>
              <label htmlFor="save-video-url" className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                YouTube URL or Video ID
              </label>
              <input
                id="save-video-url"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="h-9 w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="save-video-folder" className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                Folder
              </label>
              <select
                id="save-video-folder"
                value={folderInput}
                onChange={(e) => setFolderInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
              >
                <option value="Research">Research</option>
                <option value="Inspiration">Inspiration</option>
                <option value="Watch Later">Watch Later</option>
                <option value="Competitors">Competitors</option>
              </select>
            </div>

            <div>
              <label htmlFor="save-video-notes" className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                Personal Notes
              </label>
              <textarea
                id="save-video-notes"
                rows={3}
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Key takeaways, timestamps, editing ideas..."
                className="w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] p-2.5 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
              />
            </div>

            {urlError && <p className="text-xs font-medium text-red-500">{urlError}</p>}

            <button
              type="submit"
              disabled={savingVideo}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2F80D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256BB8] disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{savingVideo ? 'Fetching Metadata...' : 'Save Video'}</span>
            </button>
          </form>
        </section>

        <section className="space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Saved Videos ({visibleVideos.length})
            </h2>
            <div className="flex flex-wrap items-center gap-1">
              {folders.map((folder) => (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setFolderFilter(folder)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    folderFilter === folder
                      ? 'bg-[#2F80D6] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-[#141F30] dark:text-[#A8B6C8] dark:hover:bg-[#192638]'
                  }`}
                >
                  {folder}
                </button>
              ))}
            </div>
          </div>

          {visibleVideos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D5DFEC] p-8 text-center dark:border-[#1E2D45]">
              <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">
                No saved videos in this folder yet. Paste a YouTube link on the left to save one.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleVideos.map((sv) => (
                <article
                  key={sv.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#D5DFEC] bg-white p-4 sm:flex-row dark:border-[#1E2D45] dark:bg-[#141F30]"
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
                    className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-[#0B111B] sm:w-44"
                  >
                    <img
                      src={sv.thumbnailUrl || `https://i.ytimg.com/vi/${sv.videoId}/hqdefault.jpg`}
                      alt={sv.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{sv.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A8B6C8]">
                          {sv.channelTitle || 'YouTube'} · {sv.folder} · {formatRelativeDate(sv.updatedAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedVideo(sv.id)}
                        aria-label={`Delete saved video ${sv.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {editingNoteId === sv.id ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={editingNoteText}
                          onChange={(e) => setEditingNoteText(e.target.value)}
                          className="w-full rounded-lg border border-[#2F80D6] bg-[#F4F7FB] p-2 text-xs text-slate-900 focus:outline-none dark:bg-[#0B111B] dark:text-white"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateSavedVideo(sv.id, { notes: editingNoteText });
                              setEditingNoteId(null);
                            }}
                            className="rounded-lg bg-[#2F80D6] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Save Note
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="rounded-lg border border-[#D5DFEC] px-3 py-1 text-xs text-slate-600 dark:border-[#1E2D45] dark:text-[#A8B6C8]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-slate-600 dark:text-[#A8B6C8]">
                        {sv.notes || 'No personal note added.'}
                      </p>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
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
                        className="inline-flex items-center gap-1 rounded-lg bg-[#2F80D6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256BB8]"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Open in Player</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(sv.id);
                          setEditingNoteText(sv.notes);
                        }}
                        className="rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
                      >
                        Edit Note
                      </button>
                      <a
                        href={sv.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#2F80D6] dark:text-[#A8B6C8]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>YouTube</span>
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Section 2: Comment Drafts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <MessageSquareText className="h-4 w-4 text-[#2F80D6]" />
            <span>New Comment Draft</span>
          </h2>
          <form onSubmit={handleCreateDraft} className="mt-4 space-y-3">
            <div>
              <label htmlFor="draft-video-url" className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                Target Video URL (optional)
              </label>
              <input
                id="draft-video-url"
                type="text"
                value={draftVideoUrl}
                onChange={(e) => setDraftVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="h-9 w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="draft-category" className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                Category
              </label>
              <select
                id="draft-category"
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
              <label htmlFor="draft-content" className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#A8B6C8]">
                Comment Text
              </label>
              <textarea
                id="draft-content"
                rows={4}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Write a comment draft for manual posting..."
                className="w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] p-2.5 text-xs text-slate-900 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
              />
            </div>

            {draftError && <p className="text-xs font-medium text-red-500">{draftError}</p>}

            <button
              type="submit"
              disabled={savingDraft}
              className="w-full rounded-lg bg-[#2F80D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256BB8] disabled:opacity-60"
            >
              {savingDraft ? 'Saving Draft...' : 'Save Comment Draft'}
            </button>
          </form>
        </section>

        <section className="space-y-4 lg:col-span-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Saved Comment Drafts ({commentDrafts.length})
          </h2>

          {commentDrafts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D5DFEC] p-8 text-center dark:border-[#1E2D45]">
              <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">
                No comment drafts saved for this account yet.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {commentDrafts.map((draft) => (
                <article
                  key={draft.id}
                  className="rounded-xl border border-[#D5DFEC] bg-white p-4 dark:border-[#1E2D45] dark:bg-[#141F30]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#2F80D6]">
                        {draft.videoTitle || 'General Draft'} · {draft.category}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900 dark:text-white">
                        {draft.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteDraft(draft.id)}
                      aria-label={`Delete comment draft ${draft.id}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#D5DFEC] pt-3 dark:border-[#1E2D45]">
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Draft status for ${draft.id}`}
                        value={draft.status}
                        onChange={(e) =>
                          onUpdateDraft(draft.id, { status: e.target.value as CommentDraftStatus })
                        }
                        className="h-8 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-2.5 text-xs font-medium text-slate-800 dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
                      >
                        <option value="draft">Draft</option>
                        <option value="ready">Ready to Post</option>
                        <option value="posted">Posted Manually</option>
                      </select>
                      <span className="text-xs text-slate-400 dark:text-[#A8B6C8]/75">
                        {formatRelativeDate(draft.updatedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(draft.id, draft.content)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D5DFEC] px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-white dark:hover:bg-[#192638]"
                      >
                        {copiedId === draft.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {draft.videoId && (
                        <button
                          type="button"
                          onClick={() =>
                            onWatchVideo({
                              id: draft.videoId,
                              title: draft.videoTitle || `YouTube Video (${draft.videoId})`,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2F80D6] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#256BB8]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Open Video</span>
                        </button>
                      )}

                      {draft.videoUrl && (
                        <a
                          href={draft.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#2F80D6] dark:text-[#A8B6C8]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Post on YouTube</span>
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

import React from 'react';
import { Layers, Lock, PlaySquare, Sparkles } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface OnboardingViewProps {
  isSigningIn: boolean;
  isSeedingPreview: boolean;
  onConnectGoogle: () => void;
  onLoadPreviewAccounts: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  isSigningIn,
  isSeedingPreview,
  onConnectGoogle,
  onLoadPreviewAccounts,
}) => {
  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <div className="overflow-hidden rounded-2xl border border-[#D5DFEC] bg-white shadow-sm dark:border-[#1E2D45] dark:bg-[#141F30]">
        <div className="relative h-48 w-full overflow-hidden bg-[#0B111B]">
          <img
            src="/src/assets/images/yt_workspace_banner_1795881412723.jpg"
            alt="YT Control Center dark navy workspace"
            className="h-full w-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#141F30] via-[#0B111B]/55 to-transparent" />
          <div className="absolute right-6 bottom-6 left-6">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Multi-Account YouTube Control Center
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#A8B6C8]">
              Connect multiple Google accounts, switch isolated workspaces in one click, search and watch YouTube videos, and organize notes and comment drafts in persistent storage.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-4">
            <GoogleSignInButton
              onClick={onConnectGoogle}
              disabled={isSigningIn}
              label={isSigningIn ? 'Connecting Google Account...' : 'Sign in with Google'}
            />

            <button
              type="button"
              onClick={onLoadPreviewAccounts}
              disabled={isSeedingPreview}
              className="inline-flex h-[42px] items-center gap-2 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-200/70 disabled:opacity-60 dark:border-[#1E2D45] dark:bg-[#192638] dark:text-white dark:hover:bg-[#1E2D45] whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4 text-[#2F80D6]" />
              <span>{isSeedingPreview ? 'Creating Preview Accounts...' : 'Load Preview Accounts'}</span>
            </button>
          </div>

          <div className="mt-8 grid divide-y divide-[#D5DFEC] border-t border-[#D5DFEC] pt-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-[#1E2D45] dark:border-[#1E2D45]">
            <div className="py-4 first:pt-0 sm:py-0 sm:pr-6">
              <Layers className="h-5 w-5 text-[#2F80D6]" />
              <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Isolated Account Workspaces
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A8B6C8]">
                Every connected Google profile preserves its own open tabs, browsing history, saved videos, and comment drafts.
              </p>
            </div>

            <div className="py-4 sm:px-6 sm:py-0">
              <PlaySquare className="h-5 w-5 text-[#2F80D6]" />
              <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Official API & Watch Player
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A8B6C8]">
                Powered by official Google OAuth, YouTube Data API v3 feeds, and the embedded YouTube IFrame player.
              </p>
            </div>

            <div className="py-4 last:pb-0 sm:py-0 sm:pl-6">
              <Lock className="h-5 w-5 text-[#2F80D6]" />
              <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Transparent Architecture
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A8B6C8]">
                YouTube blocks full-site iframe embedding, so YT Control Center pairs real YouTube API data with embedded playback and direct youtube.com links.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

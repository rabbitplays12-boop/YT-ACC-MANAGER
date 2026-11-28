import React from 'react';
import { BookOpen, Database, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import type { Account, AppSettings, WorkspaceSection } from '../../types';

interface SettingsViewProps {
  settings: AppSettings;
  dbPath: string;
  activeAccount: Account | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRequestClearHistory: () => void;
  onLoadPreviewAccounts: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  dbPath,
  activeAccount,
  onUpdateSettings,
  onRequestClearHistory,
  onLoadPreviewAccounts,
}) => {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-5 sm:p-6">
      <div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">Settings & Setup Guide</h1>
        <p className="text-xs text-slate-600 dark:text-[#A8B6C8]">
          Workspace appearance, startup defaults, database storage details, and OAuth architecture notes.
        </p>
      </div>

      {/* Appearance & Behavior */}
      <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Appearance & Startup</h2>

        <div className="mt-4 divide-y divide-[#D5DFEC] dark:divide-[#1E2D45]">
          <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 first:pt-0">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Color Theme</p>
              <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">
                Switch between the Dark Navy control theme and Light workspace mode.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] p-1 dark:border-[#1E2D45] dark:bg-[#0B111B]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'dark' })}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  settings.theme === 'dark'
                    ? 'bg-[#2F80D6] text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#A8B6C8] dark:hover:text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dark Navy</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'light' })}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  settings.theme === 'light'
                    ? 'bg-[#2F80D6] text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#A8B6C8] dark:hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Default New-Tab Section</p>
              <p className="text-xs text-slate-500 dark:text-[#A8B6C8]">
                Initial view opened when creating a new tab or connecting a new account.
              </p>
            </div>
            <select
              aria-label="Default new-tab section"
              value={settings.defaultSection}
              onChange={(e) => onUpdateSettings({ defaultSection: e.target.value as WorkspaceSection })}
              className="h-9 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-3 text-xs font-medium text-slate-900 dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white"
            >
              <option value="home">Home</option>
              <option value="search">Search</option>
              <option value="subscriptions">Subscriptions</option>
              <option value="playlists">Playlists</option>
              <option value="channel">Channel</option>
              <option value="videos">Videos</option>
              <option value="studio">Studio</option>
              <option value="saved">Saved & Drafts</option>
            </select>
          </div>
        </div>
      </section>

      {/* Storage & Data Management */}
      <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Database className="h-4 w-4 text-[#2F80D6]" />
          <span>Database Persistence & Data</span>
        </h2>

        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] p-3.5 dark:border-[#1E2D45] dark:bg-[#0B111B]">
            <p className="text-xs font-medium text-slate-500 dark:text-[#A8B6C8]">Active Storage Backend</p>
            <p className="mt-1 break-all font-mono text-xs text-slate-900 dark:text-white">{dbPath}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeAccount && (
              <button
                type="button"
                onClick={onRequestClearHistory}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Active Account History</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLoadPreviewAccounts}
              className="rounded-lg border border-[#D5DFEC] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
            >
              Seed Preview Accounts (if empty)
            </button>
          </div>
        </div>
      </section>

      {/* Architecture & Setup Instructions */}
      <section className="rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <BookOpen className="h-4 w-4 text-[#2F80D6]" />
          <span>Architecture & Setup Guide</span>
        </h2>

        <div className="mt-3 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-[#A8B6C8]">
          <p>
            <strong className="text-slate-900 dark:text-white">1. Official Google OAuth & In-Memory Tokens:</strong>{' '}
            Accounts connect via Firebase Authentication&apos;s Google OAuth popup (`prompt: select_account`) requesting{' '}
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono dark:bg-[#0B111B]">youtube.readonly</code>,{' '}
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono dark:bg-[#0B111B]">userinfo.profile</code>, and{' '}
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono dark:bg-[#0B111B]">userinfo.email</code>. Access tokens stay strictly in memory—never written to disk or <code className="font-mono">localStorage</code>—so after a browser reload, click <em>Reconnect</em> on any saved account to refresh its live API token.
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">2. Why API Workspace + Embedded Player Instead of Full-Site Iframe:</strong>{' '}
            YouTube enforces <code className="font-mono">X-Frame-Options: SAMEORIGIN</code> on <code className="font-mono">youtube.com</code> and <code className="font-mono">studio.youtube.com</code>, and browsers do not allow a web app to isolate Google session cookies inside third-party frames. Therefore, YT Control Center pairs real YouTube Data API v3 data, official YouTube IFrame video playback, and persistent per-account workspace state, with one-click external links when full <code className="font-mono">youtube.com</code> interaction is needed.
          </p>
          <p className="flex items-center gap-1.5 text-slate-700 dark:text-white">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
            <span>Zero Google passwords are ever requested or stored by this application.</span>
          </p>
        </div>
      </section>
    </div>
  );
};

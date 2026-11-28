import React from 'react';
import {
  CheckCircle2,
  KeyRound,
  Plus,
  Settings,
  Tv,
  Users,
  X,
} from 'lucide-react';
import type { Account, WorkspaceSection } from '../types';
import { getInitials } from '../utils/formatters';

interface AccountSidebarProps {
  accounts: Account[];
  activeAccountId: string | null;
  liveTokenMap: Record<string, boolean>;
  currentSection: WorkspaceSection;
  isSigningIn: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectAccount: (accountId: string) => void;
  onAddGoogleAccount: () => void;
  onNavigateSection: (section: WorkspaceSection) => void;
}

export const AccountSidebar: React.FC<AccountSidebarProps> = ({
  accounts,
  activeAccountId,
  liveTokenMap,
  currentSection,
  isSigningIn,
  mobileOpen,
  onCloseMobile,
  onSelectAccount,
  onAddGoogleAccount,
  onNavigateSection,
}) => {
  const sidebarBody = (
    <aside
      aria-label="Google Accounts Sidebar"
      className="flex h-full w-72 shrink-0 flex-col border-r border-[#D5DFEC] bg-[#EAF0F8] text-slate-900 dark:border-[#1E2D45] dark:bg-[#101A29] dark:text-white"
    >
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-[#D5DFEC] px-4 dark:border-[#1E2D45]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2F80D6] text-white shadow-sm">
            <Tv className="h-4 w-4" />
          </div>
          <span className="text-[15px] font-bold tracking-tight whitespace-nowrap">
            YT Control Center
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 lg:hidden dark:text-[#A8B6C8] dark:hover:bg-[#192638]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Connected Accounts List */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <span className="text-xs font-semibold tracking-wide text-slate-500 dark:text-[#A8B6C8]">
          Connected Accounts ({accounts.length})
        </span>
      </div>

      <nav aria-label="Accounts" className="flex-1 space-y-1.5 overflow-y-auto px-3 py-1">
        {accounts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5DFEC] p-4 text-center dark:border-[#1E2D45]">
            <p className="text-xs font-medium text-slate-700 dark:text-[#A8B6C8]">
              No Google accounts connected yet.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B6C8]/75">
              Connect an account below to launch its dedicated YouTube workspace.
            </p>
          </div>
        ) : (
          accounts.map((acc) => {
            const isSelected = acc.id === activeAccountId;
            const isLive = Boolean(liveTokenMap[acc.googleSub]);
            const displayTitle = acc.localLabel || acc.displayName;
            const statusText = acc.isPreview
              ? 'Preview mode'
              : isLive
              ? 'Connected'
              : 'Reconnect';

            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => {
                  onSelectAccount(acc.id);
                  onCloseMobile();
                }}
                aria-current={isSelected ? 'true' : undefined}
                aria-label={`Select account ${displayTitle}`}
                className={`group flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 ${
                  isSelected
                    ? 'border-[#2F80D6] bg-[#2F80D6]/12 shadow-sm dark:bg-[#192638]'
                    : 'border-transparent hover:border-[#D5DFEC] hover:bg-white/70 dark:hover:border-[#1E2D45] dark:hover:bg-[#141F30]'
                }`}
              >
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#D5DFEC] bg-[#2F80D6]/20 dark:border-[#1E2D45]">
                  {acc.avatarUrl ? (
                    <img
                      src={acc.avatarUrl}
                      alt={displayTitle}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs font-bold text-[#2F80D6]">
                      {getInitials(displayTitle)}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {displayTitle}
                    </span>
                  </div>
                  <p className="truncate text-xs text-slate-600 dark:text-[#A8B6C8]">
                    {acc.channelTitle || acc.email || 'No channel linked'}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                    {isLive ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          {statusText}
                        </span>
                      </>
                    ) : acc.isPreview ? (
                      <span className="font-medium text-[#2F80D6]">{statusText}</span>
                    ) : (
                      <>
                        <KeyRound className="h-3 w-3 shrink-0 text-amber-500" />
                        <span className="font-medium text-amber-600 dark:text-amber-400">
                          {statusText}
                        </span>
                      </>
                    )}
                    {acc.channelHandle && (
                      <>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="truncate text-slate-500 dark:text-[#A8B6C8]/80">
                          {acc.channelHandle}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </nav>

      {/* Bottom Controls */}
      <div className="space-y-2 border-t border-[#D5DFEC] p-3 dark:border-[#1E2D45]">
        <button
          type="button"
          onClick={onAddGoogleAccount}
          disabled={isSigningIn}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2F80D6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#256BB8] disabled:opacity-60 whitespace-nowrap"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>{isSigningIn ? 'Connecting...' : 'Add Google Account'}</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onNavigateSection('accounts');
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              currentSection === 'accounts'
                ? 'border-[#2F80D6] bg-[#2F80D6]/15 text-[#2F80D6] dark:text-white'
                : 'border-[#D5DFEC] text-slate-700 hover:bg-white dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#141F30] dark:hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>Accounts</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigateSection('settings');
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              currentSection === 'settings'
                ? 'border-[#2F80D6] bg-[#2F80D6]/15 text-[#2F80D6] dark:text-white'
                : 'border-[#D5DFEC] text-slate-700 hover:bg-white dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#141F30] dark:hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
            <span>Settings</span>
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop permanent sidebar */}
      <div className="hidden h-full lg:block">{sidebarBody}</div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            aria-label="Close sidebar overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/60"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
};

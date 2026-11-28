import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Clock,
  Compass,
  Film,
  Home,
  LayoutDashboard,
  ListVideo,
  Menu,
  Play,
  Plus,
  RefreshCw,
  Search,
  Tv2,
  UserCheck,
  X,
} from 'lucide-react';
import type { Account, WorkspaceRoute, WorkspaceSection, WorkspaceTab } from '../types';
import { formatRouteAddress } from '../utils/youtubeUrl';
import { getInitials } from '../utils/formatters';

interface BrowserChromeProps {
  activeAccount: Account | null;
  isLiveToken: boolean;
  tabs: WorkspaceTab[];
  activeTab: WorkspaceTab | null;
  onOpenMobileSidebar: () => void;
  onSelectTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseTab: (tabId: string) => void;
  onBack: () => void;
  onForward: () => void;
  onRefresh: () => void;
  onHome: () => void;
  onSubmitAddress: (rawInput: string) => void;
  onNavigateRoute: (route: WorkspaceRoute) => void;
  onReconnectAccount: () => void;
}

const WORKSPACE_NAV: Array<{ section: WorkspaceSection; label: string; icon: React.FC<{ className?: string }> }> = [
  { section: 'home', label: 'Home', icon: Home },
  { section: 'search', label: 'Search', icon: Search },
  { section: 'subscriptions', label: 'Subscriptions', icon: UserCheck },
  { section: 'history', label: 'History', icon: Clock },
  { section: 'playlists', label: 'Playlists', icon: ListVideo },
  { section: 'channel', label: 'Channel', icon: Tv2 },
  { section: 'videos', label: 'Videos', icon: Film },
  { section: 'studio', label: 'Studio', icon: LayoutDashboard },
  { section: 'saved', label: 'Saved & Drafts', icon: Bookmark },
];

export const BrowserChrome: React.FC<BrowserChromeProps> = ({
  activeAccount,
  isLiveToken,
  tabs,
  activeTab,
  onOpenMobileSidebar,
  onSelectTab,
  onNewTab,
  onCloseTab,
  onBack,
  onForward,
  onRefresh,
  onHome,
  onSubmitAddress,
  onNavigateRoute,
  onReconnectAccount,
}) => {
  const currentAddress = activeTab ? formatRouteAddress(activeTab.route) : 'yt://home';
  const [addressInput, setAddressInput] = useState(currentAddress);

  useEffect(() => {
    setAddressInput(currentAddress);
  }, [currentAddress]);

  const canGoBack = activeTab ? activeTab.historyIndex > 0 : false;
  const canGoForward = activeTab ? activeTab.historyIndex < activeTab.history.length - 1 : false;
  const currentSection = activeTab?.route.section ?? 'home';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitAddress(addressInput);
  };

  return (
    <header className="shrink-0 border-b border-[#D5DFEC] bg-white dark:border-[#1E2D45] dark:bg-[#101A29]">
      {/* Row 1: Browser Tab Strip (only when an account workspace is active) */}
      {activeAccount && (
        <div className="flex items-center gap-1.5 border-b border-[#D5DFEC] px-3 pt-2 dark:border-[#1E2D45]">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open accounts sidebar"
            className="mb-1.5 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-[#A8B6C8] dark:hover:bg-[#192638]"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex flex-1 items-center gap-1 overflow-x-auto" role="tablist" aria-label="Workspace Tabs">
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab?.id;
              return (
                <div
                  key={tab.id}
                  className={`group flex max-w-[210px] shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'border-[#D5DFEC] bg-[#F4F7FB] text-slate-900 dark:border-[#1E2D45] dark:bg-[#141F30] dark:text-white'
                      : 'border-transparent text-slate-500 hover:bg-slate-100/70 hover:text-slate-900 dark:text-[#A8B6C8] dark:hover:bg-[#141F30]/60 dark:hover:text-white'
                  }`}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectTab(tab.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    {tab.route.section === 'watch' ? (
                      <Play className="h-3 w-3 shrink-0 text-[#2F80D6]" />
                    ) : (
                      <Compass className="h-3 w-3 shrink-0 text-slate-400 dark:text-[#A8B6C8]" />
                    )}
                    <span className="truncate">{tab.title}</span>
                  </button>
                  {tabs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onCloseTab(tab.id)}
                      aria-label={`Close tab ${tab.title}`}
                      className="rounded p-0.5 text-slate-400 opacity-75 transition-colors hover:bg-slate-200 hover:text-slate-900 hover:opacity-100 dark:hover:bg-[#192638] dark:hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={onNewTab}
              aria-label="New tab"
              className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {/* Active Account Indicator */}
          <div className="mb-1.5 hidden items-center gap-2 sm:flex">
            <div className="flex items-center gap-2 rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] px-2.5 py-1 dark:border-[#1E2D45] dark:bg-[#141F30]">
              {activeAccount.avatarUrl ? (
                <img
                  src={activeAccount.avatarUrl}
                  alt={activeAccount.localLabel || activeAccount.displayName}
                  referrerPolicy="no-referrer"
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2F80D6]/20 text-[10px] font-bold text-[#2F80D6]">
                  {getInitials(activeAccount.localLabel || activeAccount.displayName)}
                </span>
              )}
              <span className="max-w-[140px] truncate text-xs font-semibold text-slate-800 dark:text-white">
                {activeAccount.localLabel || activeAccount.displayName}
              </span>
              {!activeAccount.isPreview && !isLiveToken && (
                <button
                  type="button"
                  onClick={onReconnectAccount}
                  className="rounded bg-[#2F80D6] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#256BB8] whitespace-nowrap"
                >
                  Reconnect
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Row 2: Browser Navigation Toolbar */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
        {!activeAccount && (
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open accounts sidebar"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-[#A8B6C8] dark:hover:bg-[#192638]"
          >
            <Menu className="h-4 w-4" />
          </button>
        )}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack}
            aria-label="Back"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D5DFEC] text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-35 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onForward}
            disabled={!canGoForward}
            aria-label="Forward"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D5DFEC] text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-35 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D5DFEC] text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onHome}
            aria-label="Home"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D5DFEC] text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-w-[220px] flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#A8B6C8]" />
            <input
              type="text"
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              aria-label="YouTube URL or search bar"
              placeholder="Paste YouTube URL, type yt://studio, or search YouTube..."
              className="h-9 w-full rounded-lg border border-[#D5DFEC] bg-[#F4F7FB] pr-3 pl-9 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#2F80D6] focus:outline-none dark:border-[#1E2D45] dark:bg-[#0B111B] dark:text-white dark:placeholder:text-[#A8B6C8]/70"
            />
          </div>
          <button
            type="submit"
            className="h-9 rounded-lg bg-[#2F80D6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#256BB8] whitespace-nowrap shrink-0"
          >
            Go
          </button>
        </form>
      </div>

      {/* Row 3: Account-Specific YouTube Workspace Sections */}
      {activeAccount && (
        <nav
          aria-label="Account Workspace Sections"
          className="flex items-center gap-1 overflow-x-auto border-t border-[#D5DFEC] bg-[#F4F7FB]/70 px-3 py-1.5 dark:border-[#1E2D45] dark:bg-[#0B111B]/50"
        >
          {WORKSPACE_NAV.map((item) => {
            const Icon = item.icon;
            const active = currentSection === item.section;
            return (
              <button
                key={item.section}
                type="button"
                onClick={() => onNavigateRoute({ section: item.section })}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#2F80D6] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
};

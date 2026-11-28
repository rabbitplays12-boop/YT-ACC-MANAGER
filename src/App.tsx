import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { AccountSidebar } from './components/AccountSidebar';
import { BrowserChrome } from './components/BrowserChrome';
import { ConfirmModal } from './components/ConfirmModal';
import { OnboardingView } from './components/OnboardingView';
import { AccountManagerView } from './components/views/AccountManagerView';
import { ChannelView, StudioView, VideosView } from './components/views/ChannelVideosStudioViews';
import { HistoryView } from './components/views/HistoryView';
import { HomeView } from './components/views/HomeView';
import { PlaylistsView } from './components/views/PlaylistsView';
import { SavedDraftsView } from './components/views/SavedDraftsView';
import { SearchView } from './components/views/SearchView';
import { SettingsView } from './components/views/SettingsView';
import { SubscriptionsView } from './components/views/SubscriptionsView';
import { WatchView } from './components/views/WatchView';
import { api } from './services/api';
import {
  cacheAccountToken,
  clearTokenForGoogleSub,
  getTokenForGoogleSub,
  hasLiveToken,
  initAuthListener,
  signInGoogleAccount,
} from './services/googleAuth';
import type {
  Account,
  ActivityItem,
  AppSettings,
  CommentDraft,
  CommentDraftStatus,
  SavedVideo,
  WatchHistoryItem,
  WorkspaceRoute,
  WorkspaceSection,
  WorkspaceTab,
  YouTubeVideoItem,
} from './types';
import {
  buildCanonicalYouTubeUrl,
  formatRouteAddress,
  formatRouteTitle,
  goBackTab,
  goForwardTab,
  parseBrowserBarInput,
  pushTabHistory,
} from './utils/youtubeUrl';

type ConfirmState =
  | { kind: 'remove-account'; account: Account }
  | { kind: 'clear-history'; accountId: string; accountName: string }
  | { kind: 'delete-saved'; videoRowId: string; title: string }
  | { kind: 'delete-draft'; draftId: string }
  | null;

export default function App() {
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);
  const [tabs, setTabs] = useState<WorkspaceTab[]>([]);
  const [savedVideos, setSavedVideos] = useState<SavedVideo[]>([]);
  const [commentDrafts, setCommentDrafts] = useState<CommentDraft[]>([]);
  const [watchHistory, setWatchHistory] = useState<WatchHistoryItem[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    theme: 'dark',
    defaultSection: 'home',
    density: 'comfortable',
    openExternalInNewTab: true,
  });
  const [dbPath, setDbPath] = useState('');

  // Global view override when 0 accounts exist (e.g., Settings or Account Manager)
  const [fallbackSection, setFallbackSection] = useState<WorkspaceSection>('home');
  const [liveTokenVersion, setLiveTokenVersion] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSeedingPreview, setIsSeedingPreview] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{ message: string; helpUrl?: string } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const activeAccount = accounts.find((a) => a.id === activeAccountId) ?? null;
  const activeTab = tabs.find((t) => t.isActive) ?? tabs[0] ?? null;

  const liveTokenMap: Record<string, boolean> = {};
  for (const acc of accounts) {
    liveTokenMap[acc.googleSub] = hasLiveToken(acc.googleSub);
  }
  const activeAccessToken = activeAccount ? getTokenForGoogleSub(activeAccount.googleSub) : null;

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Listen to Firebase auth state
  useEffect(() => {
    const unsub = initAuthListener(() => {
      setLiveTokenVersion((v) => v + 1);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeAccountId, activeTab?.id, activeTab?.route.section, fallbackSection]);

  const loadWorkspace = useCallback(async (seedIfAutostart = false) => {
    try {
      let data = await api.getWorkspace();
      const params = new URLSearchParams(window.location.search);
      if (seedIfAutostart && params.get('autostart') === '1' && data.accounts.length === 0) {
        await api.seedPreviewAccounts();
        data = await api.getWorkspace();
      }
      setAccounts(data.accounts);
      setActiveAccountId(data.activeAccountId);
      setTabs(data.tabs);
      setSavedVideos(data.savedVideos);
      setCommentDrafts(data.commentDrafts);
      setWatchHistory(data.watchHistory);
      setActivity(data.activity);
      setSettings(data.settings);
      setDbPath(data.dbPath);
    } catch (err) {
      setErrorBanner({
        message: err instanceof Error ? err.message : 'Failed to initialize workspace database.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace(true);
  }, [loadWorkspace]);

  const persistTabs = useCallback(
    async (accountId: string, nextTabs: WorkspaceTab[]) => {
      setTabs(nextTabs);
      try {
        await api.saveAccountTabs(accountId, nextTabs);
      } catch (err) {
        setErrorBanner({ message: err instanceof Error ? err.message : 'Failed to save tab state.' });
      }
    },
    [],
  );

  const handleSelectAccount = async (accountId: string) => {
    if (accountId === activeAccountId) return;
    setErrorBanner(null);
    try {
      const data = await api.selectAccount(accountId);
      setActiveAccountId(data.account.id);
      setTabs(data.tabs);
      setSavedVideos(data.savedVideos);
      setCommentDrafts(data.commentDrafts);
      setWatchHistory(data.watchHistory);
      setActivity(data.activity);
    } catch (err) {
      setErrorBanner({ message: err instanceof Error ? err.message : 'Failed to switch account.' });
    }
  };

  const handleConnectGoogleAccount = async (loginHint?: string) => {
    setErrorBanner(null);
    setIsSigningIn(true);
    try {
      const authRes = await signInGoogleAccount(loginHint);
      let profile: Record<string, unknown> = {
        googleSub: authRes.fallbackSub,
        displayName: authRes.fallbackName,
        email: authRes.fallbackEmail,
        avatarUrl: authRes.fallbackAvatar,
      };
      let pendingWarning: { message: string; helpUrl?: string } | null = null;

      try {
        const ytProfile = await api.fetchGoogleProfile(authRes.accessToken);
        const { youtubeApiWarning, ...cleanProfile } = ytProfile;
        profile = cleanProfile;
        if (cleanProfile.googleSub && cleanProfile.googleSub !== authRes.fallbackSub) {
          cacheAccountToken(cleanProfile.googleSub, authRes.accessToken);
        }
        if (youtubeApiWarning) {
          pendingWarning = {
            message: youtubeApiWarning.message,
            helpUrl: youtubeApiWarning.helpUrl,
          };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not fetch Google YouTube profile.';
        const helpUrl = err instanceof Error && 'helpUrl' in err ? (err as { helpUrl?: string }).helpUrl : undefined;
        pendingWarning = { message: msg, helpUrl };
      }

      const connectRes = await api.connectAccount(profile);
      cacheAccountToken(connectRes.account.googleSub, authRes.accessToken);
      await loadWorkspace(false);
      setLiveTokenVersion((v) => v + 1);
      if (pendingWarning) {
        setErrorBanner(pendingWarning);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google authentication failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorBanner({ message: msg });
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLoadPreviewAccounts = async () => {
    setErrorBanner(null);
    setIsSeedingPreview(true);
    try {
      await api.seedPreviewAccounts();
      await loadWorkspace(false);
    } catch (err) {
      setErrorBanner({ message: err instanceof Error ? err.message : 'Failed to load preview accounts.' });
    } finally {
      setIsSeedingPreview(false);
    }
  };

  const navigateActiveTab = useCallback(
    async (route: WorkspaceRoute, customTitle?: string) => {
      if (!activeAccount) {
        setFallbackSection(route.section);
        return;
      }
      if (!activeTab) return;
      const updatedTab = pushTabHistory(activeTab, route, customTitle);
      const nextTabs = tabs.map((t) => (t.id === activeTab.id ? updatedTab : t));
      await persistTabs(activeAccount.id, nextTabs);
    },
    [activeAccount, activeTab, tabs, persistTabs],
  );

  const handleSelectTab = async (tabId: string) => {
    if (!activeAccount) return;
    const nextTabs = tabs.map((t) => ({ ...t, isActive: t.id === tabId }));
    await persistTabs(activeAccount.id, nextTabs);
  };

  const handleNewTab = async () => {
    if (!activeAccount) return;
    const route: WorkspaceRoute = { section: settings.defaultSection || 'home' };
    const title = formatRouteTitle(route);
    const newTab: WorkspaceTab = {
      id: crypto.randomUUID(),
      accountId: activeAccount.id,
      title,
      route,
      history: [{ route, title, address: formatRouteAddress(route) }],
      historyIndex: 0,
      isActive: true,
      sortOrder: tabs.length,
      updatedAt: new Date().toISOString(),
    };
    const nextTabs = tabs.map((t) => ({ ...t, isActive: false })).concat(newTab);
    await persistTabs(activeAccount.id, nextTabs);
  };

  const handleCloseTab = async (tabId: string) => {
    if (!activeAccount || tabs.length <= 1) return;
    const idx = tabs.findIndex((t) => t.id === tabId);
    const remaining = tabs.filter((t) => t.id !== tabId);
    const closedWasActive = tabs[idx]?.isActive;
    const nextTabs = remaining.map((t, i) => ({
      ...t,
      isActive: closedWasActive ? i === Math.max(0, idx - 1) : t.isActive,
      sortOrder: i,
    }));
    await persistTabs(activeAccount.id, nextTabs);
  };

  const handleBack = async () => {
    if (!activeAccount || !activeTab) return;
    const prev = goBackTab(activeTab);
    if (prev === activeTab) return;
    await persistTabs(
      activeAccount.id,
      tabs.map((t) => (t.id === activeTab.id ? prev : t)),
    );
  };

  const handleForward = async () => {
    if (!activeAccount || !activeTab) return;
    const next = goForwardTab(activeTab);
    if (next === activeTab) return;
    await persistTabs(
      activeAccount.id,
      tabs.map((t) => (t.id === activeTab.id ? next : t)),
    );
  };

  const handleRefresh = () => {
    setRefreshKey((k) => k + 1);
  };

  const handleWatchVideo = async (video: {
    id: string;
    title: string;
    channelTitle?: string;
    thumbnailUrl?: string;
  }) => {
    if (!activeAccount) return;
    await navigateActiveTab(
      { section: 'watch', videoId: video.id, videoTitle: video.title },
      video.title,
    );
    try {
      const res = await api.recordHistory(activeAccount.id, {
        itemType: 'video',
        itemId: video.id,
        title: video.title,
        subtitle: video.channelTitle ?? 'YouTube',
        thumbnailUrl: video.thumbnailUrl ?? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
        url: buildCanonicalYouTubeUrl(video.id),
      });
      setWatchHistory((prev) => [res.entry, ...prev.filter((h) => h.id !== res.entry.id)]);
    } catch {
      // Non-blocking history log
    }
  };

  const handleRecordSearch = async (query: string) => {
    if (!activeAccount || !query.trim()) return;
    try {
      const res = await api.recordHistory(activeAccount.id, {
        itemType: 'search',
        itemId: query.trim(),
        title: `Searched: ${query.trim()}`,
        subtitle: activeAccount.localLabel || activeAccount.displayName,
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`,
      });
      setWatchHistory((prev) => [res.entry, ...prev.filter((h) => h.id !== res.entry.id)]);
    } catch {
      // Non-blocking
    }
  };

  const handleSubmitAddress = async (rawInput: string) => {
    const parsed = parseBrowserBarInput(rawInput);
    if (parsed.section === 'watch' && parsed.videoId) {
      let resolvedTitle = `YouTube Video (${parsed.videoId})`;
      let channelTitle = 'YouTube';
      let thumbnailUrl = `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`;
      try {
        const meta = await api.lookupYouTubeOembed(parsed.videoId);
        resolvedTitle = meta.title;
        channelTitle = meta.channelTitle;
        thumbnailUrl = meta.thumbnailUrl;
      } catch {
        // Fallback title
      }
      await handleWatchVideo({
        id: parsed.videoId,
        title: resolvedTitle,
        channelTitle,
        thumbnailUrl,
      });
      return;
    }

    if (parsed.section === 'search' && parsed.query) {
      await handleRecordSearch(parsed.query);
    }
    await navigateActiveTab(parsed);
  };

  const handleSaveVideoItem = async (video: YouTubeVideoItem) => {
    if (!activeAccount) return;
    try {
      const res = await api.saveVideo(activeAccount.id, {
        url: buildCanonicalYouTubeUrl(video.id),
        title: video.title,
        channelTitle: video.channelTitle,
        thumbnailUrl: video.thumbnailUrl,
        folder: 'Research',
        notes: '',
      });
      setSavedVideos((prev) => [res.savedVideo, ...prev]);
    } catch (err) {
      setErrorBanner({ message: err instanceof Error ? err.message : 'Failed to save video.' });
    }
  };

  const handleTokenExpired = useCallback(() => {
    if (!activeAccount) return;
    clearTokenForGoogleSub(activeAccount.googleSub);
    setLiveTokenVersion((v) => v + 1);
    setErrorBanner({
      message: `OAuth session expired for ${activeAccount.localLabel || activeAccount.displayName}. Click Reconnect to refresh live YouTube API access.`,
    });
  }, [activeAccount]);

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    const state = confirmState;
    setConfirmState(null);

    try {
      if (state.kind === 'remove-account') {
        clearTokenForGoogleSub(state.account.googleSub);
        await api.removeAccount(state.account.id);
        await loadWorkspace(false);
      } else if (state.kind === 'clear-history') {
        await api.clearHistory(state.accountId);
        setWatchHistory([]);
      } else if (state.kind === 'delete-saved' && activeAccount) {
        await api.deleteSavedVideo(activeAccount.id, state.videoRowId);
        setSavedVideos((prev) => prev.filter((v) => v.id !== state.videoRowId));
      } else if (state.kind === 'delete-draft' && activeAccount) {
        await api.deleteDraft(activeAccount.id, state.draftId);
        setCommentDrafts((prev) => prev.filter((d) => d.id !== state.draftId));
      }
    } catch (err) {
      setErrorBanner({ message: err instanceof Error ? err.message : 'Operation failed.' });
    }
  };

  const renderMainContent = () => {
    if (loading) {
      return (
        <div className="flex h-full items-center justify-center p-8 text-sm text-slate-500 dark:text-[#A8B6C8]">
          Loading YT Control Center workspace...
        </div>
      );
    }

    const currentSection = activeAccount ? activeTab?.route.section ?? 'home' : fallbackSection;

    if (currentSection === 'accounts') {
      return (
        <AccountManagerView
          accounts={accounts}
          activeAccountId={activeAccountId}
          liveTokenMap={liveTokenMap}
          isSigningIn={isSigningIn}
          onAddGoogleAccount={() => handleConnectGoogleAccount()}
          onReconnectAccount={(acc) => handleConnectGoogleAccount(acc.isPreview ? undefined : acc.email)}
          onSelectAccount={async (id) => {
            await handleSelectAccount(id);
            navigateActiveTab({ section: 'home' });
          }}
          onRenameAccount={async (id, label) => {
            const res = await api.renameAccount(id, label);
            setAccounts((prev) => prev.map((a) => (a.id === id ? res.account : a)));
          }}
          onRefreshAccountInfo={async (acc) => {
            const token = getTokenForGoogleSub(acc.googleSub);
            if (!token) return;
            try {
              const ytProfile = await api.fetchGoogleProfile(token);
              const { youtubeApiWarning, ...cleanProfile } = ytProfile;
              const res = await api.connectAccount(cleanProfile);
              setAccounts((prev) => prev.map((a) => (a.id === acc.id ? res.account : a)));
              if (youtubeApiWarning) {
                setErrorBanner({
                  message: youtubeApiWarning.message,
                  helpUrl: youtubeApiWarning.helpUrl,
                });
              }
            } catch (err) {
              setErrorBanner({
                message: err instanceof Error ? err.message : 'Failed to refresh Google/YouTube account info.',
              });
            }
          }}
          onRequestRemoveAccount={(acc) => setConfirmState({ kind: 'remove-account', account: acc })}
        />
      );
    }

    if (currentSection === 'settings') {
      return (
        <SettingsView
          settings={settings}
          dbPath={dbPath}
          activeAccount={activeAccount}
          onUpdateSettings={async (patch) => {
            const res = await api.updateSettings(patch);
            setSettings(res.settings);
          }}
          onRequestClearHistory={() => {
            if (!activeAccount) return;
            setConfirmState({
              kind: 'clear-history',
              accountId: activeAccount.id,
              accountName: activeAccount.localLabel || activeAccount.displayName,
            });
          }}
          onLoadPreviewAccounts={handleLoadPreviewAccounts}
        />
      );
    }

    if (!activeAccount) {
      return (
        <OnboardingView
          isSigningIn={isSigningIn}
          isSeedingPreview={isSeedingPreview}
          onConnectGoogle={() => handleConnectGoogleAccount()}
          onLoadPreviewAccounts={handleLoadPreviewAccounts}
        />
      );
    }

    const route = activeTab?.route ?? { section: 'home' };

    switch (route.section) {
      case 'home':
        return (
          <HomeView
            account={activeAccount}
            allAccounts={accounts}
            accessToken={activeAccessToken}
            savedVideos={savedVideos}
            commentDrafts={commentDrafts}
            activity={activity}
            refreshKey={refreshKey}
            onNavigate={navigateActiveTab}
            onWatchVideo={handleWatchVideo}
            onSaveVideoItem={handleSaveVideoItem}
            onReconnect={() =>
              handleConnectGoogleAccount(activeAccount.isPreview ? undefined : activeAccount.email)
            }
            onTokenExpired={handleTokenExpired}
          />
        );

      case 'search':
        return (
          <SearchView
            account={activeAccount}
            accessToken={activeAccessToken}
            initialQuery={route.query}
            initialChannelId={route.channelId}
            savedVideos={savedVideos}
            refreshKey={refreshKey}
            onUpdateQuery={(q) => navigateActiveTab({ section: 'search', query: q })}
            onWatchVideo={handleWatchVideo}
            onSaveVideoItem={handleSaveVideoItem}
            onOpenChannel={(channelId, channelTitle) =>
              navigateActiveTab(
                { section: 'search', channelId, query: '' },
                `Channel: ${channelTitle}`,
              )
            }
            onRecordSearch={handleRecordSearch}
            onReconnect={() =>
              handleConnectGoogleAccount(activeAccount.isPreview ? undefined : activeAccount.email)
            }
            onTokenExpired={handleTokenExpired}
          />
        );

      case 'subscriptions':
        return (
          <SubscriptionsView
            account={activeAccount}
            accessToken={activeAccessToken}
            refreshKey={refreshKey}
            onBrowseChannelVideos={(channelId, channelTitle) =>
              navigateActiveTab(
                { section: 'search', channelId, query: '' },
                `Channel: ${channelTitle}`,
              )
            }
            onReconnect={() =>
              handleConnectGoogleAccount(activeAccount.isPreview ? undefined : activeAccount.email)
            }
            onTokenExpired={handleTokenExpired}
          />
        );

      case 'history':
        return (
          <HistoryView
            account={activeAccount}
            history={watchHistory}
            onWatchVideo={handleWatchVideo}
            onRunSearch={(q) => navigateActiveTab({ section: 'search', query: q })}
            onRequestClearHistory={() =>
              setConfirmState({
                kind: 'clear-history',
                accountId: activeAccount.id,
                accountName: activeAccount.localLabel || activeAccount.displayName,
              })
            }
          />
        );

      case 'playlists':
        return (
          <PlaylistsView
            account={activeAccount}
            accessToken={activeAccessToken}
            initialPlaylistId={route.playlistId}
            savedVideos={savedVideos}
            refreshKey={refreshKey}
            onWatchVideo={handleWatchVideo}
            onSaveVideoItem={handleSaveVideoItem}
            onReconnect={() =>
              handleConnectGoogleAccount(activeAccount.isPreview ? undefined : activeAccount.email)
            }
            onTokenExpired={handleTokenExpired}
          />
        );

      case 'channel':
        return (
          <ChannelView
            account={activeAccount}
            accessToken={activeAccessToken}
            savedVideos={savedVideos}
            refreshKey={refreshKey}
            onWatchVideo={handleWatchVideo}
            onSaveVideoItem={handleSaveVideoItem}
            onReconnect={() =>
              handleConnectGoogleAccount(activeAccount.isPreview ? undefined : activeAccount.email)
            }
            onTokenExpired={handleTokenExpired}
          />
        );

      case 'videos':
        return (
          <VideosView
            account={activeAccount}
            accessToken={activeAccessToken}
            savedVideos={savedVideos}
            refreshKey={refreshKey}
            onWatchVideo={handleWatchVideo}
            onSaveVideoItem={handleSaveVideoItem}
            onReconnect={() =>
              handleConnectGoogleAccount(activeAccount.isPreview ? undefined : activeAccount.email)
            }
            onTokenExpired={handleTokenExpired}
          />
        );

      case 'studio':
        return (
          <StudioView
            account={activeAccount}
            accessToken={activeAccessToken}
            savedVideos={savedVideos}
            refreshKey={refreshKey}
            onWatchVideo={handleWatchVideo}
            onSaveVideoItem={handleSaveVideoItem}
            onReconnect={() =>
              handleConnectGoogleAccount(activeAccount.isPreview ? undefined : activeAccount.email)
            }
            onTokenExpired={handleTokenExpired}
          />
        );

      case 'watch':
        return (
          <WatchView
            account={activeAccount}
            videoId={route.videoId || 'M7lc1UVf-VE'}
            initialTitle={route.videoTitle}
            accessToken={activeAccessToken}
            savedVideos={savedVideos}
            commentDrafts={commentDrafts}
            refreshKey={refreshKey}
            onSaveVideo={async (payload) => {
              const res = await api.saveVideo(activeAccount.id, payload);
              setSavedVideos((prev) => [res.savedVideo, ...prev]);
            }}
            onCreateDraft={async (payload) => {
              const res = await api.createDraft(activeAccount.id, payload);
              setCommentDrafts((prev) => [res.commentDraft, ...prev]);
            }}
            onUpdateTitle={(title) => {
              if (!activeTab || activeTab.title === title) return;
              const updated = tabs.map((t) =>
                t.id === activeTab.id
                  ? { ...t, title, route: { ...t.route, videoTitle: title } }
                  : t,
              );
              persistTabs(activeAccount.id, updated);
            }}
          />
        );

      case 'saved':
        return (
          <SavedDraftsView
            account={activeAccount}
            savedVideos={savedVideos}
            commentDrafts={commentDrafts}
            onWatchVideo={handleWatchVideo}
            onSaveVideo={async (payload) => {
              const res = await api.saveVideo(activeAccount.id, payload);
              setSavedVideos((prev) => [res.savedVideo, ...prev]);
            }}
            onUpdateSavedVideo={async (rowId, patch) => {
              const res = await api.updateSavedVideo(activeAccount.id, rowId, patch);
              setSavedVideos((prev) => prev.map((v) => (v.id === rowId ? res.savedVideo : v)));
            }}
            onDeleteSavedVideo={(rowId) => {
              const target = savedVideos.find((v) => v.id === rowId);
              setConfirmState({
                kind: 'delete-saved',
                videoRowId: rowId,
                title: target?.title || 'this saved video',
              });
            }}
            onCreateDraft={async (payload) => {
              const res = await api.createDraft(activeAccount.id, payload);
              setCommentDrafts((prev) => [res.commentDraft, ...prev]);
            }}
            onUpdateDraft={async (draftId, patch: { content?: string; status?: CommentDraftStatus; category?: string }) => {
              const res = await api.updateDraft(activeAccount.id, draftId, patch);
              setCommentDrafts((prev) => prev.map((d) => (d.id === draftId ? res.commentDraft : d)));
            }}
            onDeleteDraft={(draftId) => setConfirmState({ kind: 'delete-draft', draftId })}
          />
        );

      default:
        return null;
    }
  };

  // Suppress unused warning on liveTokenVersion while ensuring token map re-renders
  void liveTokenVersion;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F4F7FB] text-slate-900 dark:bg-[#0B111B] dark:text-white">
      <AccountSidebar
        accounts={accounts}
        activeAccountId={activeAccountId}
        liveTokenMap={liveTokenMap}
        currentSection={activeAccount ? activeTab?.route.section ?? 'home' : fallbackSection}
        isSigningIn={isSigningIn}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectAccount={handleSelectAccount}
        onAddGoogleAccount={() => handleConnectGoogleAccount()}
        onNavigateSection={(section) => navigateActiveTab({ section })}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <BrowserChrome
          activeAccount={activeAccount}
          isLiveToken={Boolean(activeAccessToken)}
          tabs={tabs}
          activeTab={activeTab}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onSelectTab={handleSelectTab}
          onNewTab={handleNewTab}
          onCloseTab={handleCloseTab}
          onBack={handleBack}
          onForward={handleForward}
          onRefresh={handleRefresh}
          onHome={() => navigateActiveTab({ section: 'home' })}
          onSubmitAddress={handleSubmitAddress}
          onNavigateRoute={(route) => navigateActiveTab(route)}
          onReconnectAccount={() =>
            activeAccount &&
            handleConnectGoogleAccount(activeAccount.isPreview ? undefined : activeAccount.email)
          }
        />

        {errorBanner && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-red-500/30 bg-red-500/12 px-4 py-2.5 text-xs text-red-500"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="break-words">{errorBanner.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {errorBanner.helpUrl && (
                <a
                  href={errorBanner.helpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded border border-red-500/40 px-2.5 py-1 text-[11px] font-semibold text-red-400 hover:bg-red-500/15 whitespace-nowrap"
                >
                  Enable YouTube Data API v3
                </a>
              )}
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error message"
                className="rounded p-1 hover:bg-red-500/15"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main ref={mainScrollRef} className="flex-1 overflow-y-auto">
          {renderMainContent()}
        </main>
      </div>

      <ConfirmModal
        open={confirmState !== null}
        title={
          confirmState?.kind === 'remove-account'
            ? `Remove ${confirmState.account.localLabel || confirmState.account.displayName}?`
            : confirmState?.kind === 'clear-history'
            ? `Clear history for ${confirmState.accountName}?`
            : confirmState?.kind === 'delete-saved'
            ? 'Remove saved video?'
            : 'Delete comment draft?'
        }
        description={
          confirmState?.kind === 'remove-account'
            ? 'This removes the account profile, its open tabs, saved videos, notes, and comment drafts from persistent storage.'
            : confirmState?.kind === 'clear-history'
            ? 'All recorded watch and search history entries for this account will be permanently deleted from workspace storage.'
            : confirmState?.kind === 'delete-saved'
            ? `Remove "${confirmState.title}" and its personal notes from this account's saved library?`
            : 'This comment draft will be permanently deleted from workspace storage.'
        }
        confirmLabel={
          confirmState?.kind === 'remove-account'
            ? 'Remove Account'
            : confirmState?.kind === 'clear-history'
            ? 'Clear History'
            : 'Delete'
        }
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}

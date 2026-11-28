import React, { useState } from 'react';
import { Check, CheckCircle2, KeyRound, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import type { Account } from '../../types';
import { formatCompactNumber, getInitials } from '../../utils/formatters';
import { GoogleSignInButton } from '../GoogleSignInButton';

interface AccountManagerViewProps {
  accounts: Account[];
  activeAccountId: string | null;
  liveTokenMap: Record<string, boolean>;
  isSigningIn: boolean;
  onAddGoogleAccount: () => void;
  onReconnectAccount: (account: Account) => void;
  onSelectAccount: (accountId: string) => void;
  onRenameAccount: (accountId: string, localLabel: string) => Promise<void>;
  onRefreshAccountInfo: (account: Account) => Promise<void>;
  onRequestRemoveAccount: (account: Account) => void;
}

export const AccountManagerView: React.FC<AccountManagerViewProps> = ({
  accounts,
  activeAccountId,
  liveTokenMap,
  isSigningIn,
  onAddGoogleAccount,
  onReconnectAccount,
  onSelectAccount,
  onRenameAccount,
  onRefreshAccountInfo,
  onRequestRemoveAccount,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  const handleSaveRename = async (accountId: string) => {
    await onRenameAccount(accountId, labelDraft);
    setEditingId(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D5DFEC] bg-white p-5 dark:border-[#1E2D45] dark:bg-[#141F30]">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Multi-Account Manager</h1>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A8B6C8]">
            Add Google accounts via official Google Sign-In, rename profiles locally, refresh YouTube channel metadata, or switch workspaces.
          </p>
        </div>

        <GoogleSignInButton
          onClick={onAddGoogleAccount}
          disabled={isSigningIn}
          label={isSigningIn ? 'Connecting...' : 'Add Google Account'}
        />
      </div>

      {accounts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D5DFEC] p-10 text-center dark:border-[#1E2D45]">
          <p className="text-sm font-medium text-slate-700 dark:text-[#A8B6C8]">
            No accounts added yet. Click &ldquo;Add Google Account&rdquo; above to connect your first Google profile.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {accounts.map((acc) => {
            const isSelected = acc.id === activeAccountId;
            const isLive = Boolean(liveTokenMap[acc.googleSub]);
            const displayTitle = acc.localLabel || acc.displayName;

            return (
              <article
                key={acc.id}
                className={`flex flex-col rounded-xl border bg-white p-5 transition-colors dark:bg-[#141F30] ${
                  isSelected
                    ? 'border-[#2F80D6]'
                    : 'border-[#D5DFEC] dark:border-[#1E2D45]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    {acc.avatarUrl ? (
                      <img
                        src={acc.avatarUrl}
                        alt={displayTitle}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#2F80D6]/20 text-sm font-bold text-[#2F80D6]">
                        {getInitials(displayTitle)}
                      </div>
                    )}

                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">
                        {displayTitle}
                      </h2>
                      <p className="truncate text-xs text-slate-500 dark:text-[#A8B6C8]">{acc.email}</p>
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        {isLive ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-500">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Connected
                          </span>
                        ) : acc.isPreview ? (
                          <span className="font-semibold text-[#2F80D6]">Preview Workspace</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
                            <KeyRound className="h-3.5 w-3.5" />
                            Reconnect needed
                          </span>
                        )}
                        {acc.channelTitle && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className="truncate text-slate-600 dark:text-[#A8B6C8]">{acc.channelTitle}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {isSelected && (
                    <span className="rounded bg-[#2F80D6]/15 px-2 py-0.5 text-[11px] font-semibold text-[#2F80D6]">
                      Active
                    </span>
                  )}
                </div>

                {/* Channel stats */}
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-[#F4F7FB] p-3 text-center dark:bg-[#0B111B]">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B6C8]">Subscribers</p>
                    <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatCompactNumber(acc.subscriberCount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B6C8]">Videos</p>
                    <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatCompactNumber(acc.videoCount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B6C8]">Views</p>
                    <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatCompactNumber(acc.viewCount)}
                    </p>
                  </div>
                </div>

                {editingId === acc.id && (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      type="text"
                      value={labelDraft}
                      onChange={(e) => setLabelDraft(e.target.value)}
                      placeholder="Custom local display name"
                      aria-label="Local account name"
                      className="h-9 flex-1 rounded-lg border border-[#2F80D6] bg-[#F4F7FB] px-3 text-xs text-slate-900 focus:outline-none dark:bg-[#0B111B] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveRename(acc.id)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#2F80D6] px-3 text-xs font-semibold text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Save</span>
                    </button>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {!isSelected && (
                    <button
                      type="button"
                      onClick={() => onSelectAccount(acc.id)}
                      className="rounded-lg bg-[#2F80D6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256BB8]"
                    >
                      Switch to Account
                    </button>
                  )}

                  {!isLive && (
                    <button
                      type="button"
                      onClick={() => onReconnectAccount(acc)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F80D6] px-3 py-1.5 text-xs font-semibold text-[#2F80D6] hover:bg-[#2F80D6]/10"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>{acc.isPreview ? 'Connect Google' : 'Reconnect'}</span>
                    </button>
                  )}

                  {isLive && (
                    <button
                      type="button"
                      disabled={refreshingId === acc.id}
                      onClick={async () => {
                        setRefreshingId(acc.id);
                        try {
                          await onRefreshAccountInfo(acc);
                        } finally {
                          setRefreshingId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${refreshingId === acc.id ? 'animate-spin' : ''}`} />
                      <span>Refresh Info</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(editingId === acc.id ? null : acc.id);
                      setLabelDraft(acc.localLabel || acc.displayName);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D5DFEC] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#1E2D45] dark:text-[#A8B6C8] dark:hover:bg-[#192638] dark:hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Rename</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRequestRemoveAccount(acc)}
                    aria-label={`Remove ${displayTitle}`}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-2.5 py-1.5 text-xs font-medium text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Check,
  LogIn,
  LogOut,
  PanelLeftClose,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ConversationSummary } from '../lib/types';

interface SidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  conversations: ConversationSummary[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => void;
  onTogglePin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenSettings: () => void;
  authError: string | null;
}

interface GroupedConversations {
  label: string;
  items: ConversationSummary[];
}

function groupConversations(items: ConversationSummary[]): GroupedConversations[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfLast7 = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const pinned: ConversationSummary[] = [];
  const today: ConversationSummary[] = [];
  const yesterday: ConversationSummary[] = [];
  const week: ConversationSummary[] = [];
  const older: ConversationSummary[] = [];

  for (const c of items) {
    if (c.pinned) {
      pinned.push(c);
    } else if (c.updatedAt >= startOfToday) {
      today.push(c);
    } else if (c.updatedAt >= startOfYesterday) {
      yesterday.push(c);
    } else if (c.updatedAt >= startOfLast7) {
      week.push(c);
    } else {
      older.push(c);
    }
  }

  return [
    { label: 'Pinned', items: pinned },
    { label: 'Today', items: today },
    { label: 'Yesterday', items: yesterday },
    { label: 'Previous 7 days', items: week },
    { label: 'Older', items: older },
  ].filter((g) => g.items.length > 0);
}

export function LoomMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5 7.5C5 6.11929 6.11929 5 7.5 5H10.5C11.8807 5 13 6.11929 13 7.5V16.5C13 17.8807 14.1193 19 15.5 19H16.5C17.8807 19 19 17.8807 19 16.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M5 16.5C5 14.567 6.567 13 8.5 13H15.5C17.433 13 19 11.433 19 9.5C19 7.567 17.433 6 15.5 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />
    </svg>
  );
}

export function Sidebar({
  open,
  onCloseMobile,
  onCollapseDesktop,
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onRename,
  onTogglePin,
  onDelete,
  user,
  authReady,
  onSignIn,
  onSignOut,
  onOpenSettings,
  authError,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const groups = useMemo(() => groupConversations(filtered), [filtered]);

  const startRename = (conv: ConversationSummary) => {
    setConfirmDeleteId(null);
    setEditingId(conv.id);
    setEditingTitle(conv.title);
  };

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      onRename(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const sidebarContent = (
    <div className="flex h-full w-[264px] flex-col bg-[#F7F7F6] dark:bg-[#19191C] border-r border-[#E8E8E4] dark:border-[#27272C] select-none">
      {/* Top brand row */}
      <div className="flex h-[54px] items-center justify-between px-4 shrink-0">
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-2 text-[#18181B] dark:text-[#F2F2F4] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-lg px-1 py-0.5"
        >
          <LoomMark className="h-[18px] w-[18px] text-[#0F766E] dark:text-[#2DD4BF]" />
          <span className="font-display text-[17px] font-bold tracking-tight whitespace-nowrap shrink-0">
            Loom
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onCollapseDesktop();
            onCloseMobile();
          }}
          aria-label="Hide sidebar"
          title="Hide sidebar"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#ECECE9] dark:hover:bg-[#242429] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary New chat & search */}
      <div className="px-3 pb-2 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-between rounded-xl border border-[#E4E4DF] dark:border-[#2D2D33] bg-[#FFFFFF] dark:bg-[#222226] px-3 py-2.5 text-sm font-medium text-[#18181B] dark:text-[#F2F2F4] hover:border-[#D0D0C9] dark:hover:border-[#3D3D45] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Plus className="h-4 w-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            New chat
          </span>
          <span className="font-mono text-[11px] text-[#8A8A93] dark:text-[#71717A]">
            ⌘K
          </span>
        </button>

        {conversations.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8A8A93]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search chats"
              className="w-full rounded-lg bg-[#EFEFEC] dark:bg-[#222226] pl-8 pr-7 py-1.5 text-[13px] text-[#18181B] dark:text-[#F2F2F4] placeholder:text-[#8A8A93] dark:placeholder:text-[#71717A] focus:outline-none focus:ring-1 focus:ring-[#0F766E] dark:focus:ring-[#2DD4BF]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8A8A93] hover:text-[#18181B] dark:hover:text-[#F2F2F4] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* History list */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2 loom-scroll">
        {groups.length === 0 ? (
          <div className="px-2.5 py-8 text-center">
            <p className="text-xs text-[#71717A] dark:text-[#8A8A93]">
              {searchQuery ? 'No matching chats.' : 'Your conversations will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {groups.map((group) => (
              <div key={group.label}>
                <div className="px-2.5 pb-1.5 text-[11.5px] font-medium text-[#7A7A82] dark:text-[#7F7F89]">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((conv) => {
                    const isActive = conv.id === activeId;
                    const isEditing = editingId === conv.id;
                    const isConfirming = confirmDeleteId === conv.id;

                    if (isEditing) {
                      return (
                        <form
                          key={conv.id}
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename();
                          }}
                          className="flex items-center gap-1 rounded-lg bg-[#FFFFFF] dark:bg-[#26262B] px-2 py-1 border border-[#0F766E] dark:border-[#2DD4BF]"
                        >
                          <input
                            autoFocus
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingId(null);
                                setEditingTitle('');
                              }
                            }}
                            onBlur={commitRename}
                            maxLength={120}
                            className="flex-1 min-w-0 bg-transparent text-[13px] text-[#18181B] dark:text-[#F2F2F4] focus:outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Save title"
                            className="p-1 text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      );
                    }

                    if (isConfirming) {
                      return (
                        <div
                          key={conv.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#FEF2F2] dark:bg-[#2D1A1C] border border-[#FECACA] dark:border-[#5B252A] px-2.5 py-1.5"
                        >
                          <span className="text-xs text-[#991B1B] dark:text-[#FCA5A5] truncate">
                            Delete chat?
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onDelete(conv.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-[#DC2626] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#B91C1C] cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md px-1.5 py-0.5 text-[11px] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F2F2F4] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={conv.id}
                        className={`group relative flex items-center rounded-lg transition-colors ${
                          isActive
                            ? 'bg-[#EAEAE6] dark:bg-[#26262B] text-[#18181B] dark:text-[#F2F2F4]'
                            : 'text-[#3F3F46] dark:text-[#C4C4CC] hover:bg-[#EFEFEC] dark:hover:bg-[#212126]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(conv.id);
                            onCloseMobile();
                          }}
                          className="flex flex-1 min-w-0 items-center gap-2 px-2.5 py-2 text-left text-[13.5px] leading-snug cursor-pointer"
                        >
                          {conv.pinned && (
                            <Pin className="h-3 w-3 shrink-0 text-[#0F766E] dark:text-[#2DD4BF]" />
                          )}
                          <span className="truncate font-normal">{conv.title}</span>
                        </button>

                        <div
                          className={`flex items-center gap-0.5 pr-1.5 shrink-0 transition-opacity ${
                            isActive
                              ? 'opacity-100'
                              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onTogglePin(conv.id, !conv.pinned)}
                            title={conv.pinned ? 'Unpin' : 'Pin'}
                            aria-label={conv.pinned ? 'Unpin chat' : 'Pin chat'}
                            className="p-1 rounded-md text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F2F2F4] hover:bg-[#E0E0DB] dark:hover:bg-[#323238] cursor-pointer"
                          >
                            {conv.pinned ? (
                              <PinOff className="h-3 w-3" />
                            ) : (
                              <Pin className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => startRename(conv)}
                            title="Rename"
                            aria-label="Rename chat"
                            className="p-1 rounded-md text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F2F2F4] hover:bg-[#E0E0DB] dark:hover:bg-[#323238] cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setConfirmDeleteId(conv.id);
                            }}
                            title="Delete"
                            aria-label="Delete chat"
                            className="p-1 rounded-md text-[#71717A] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#E0E0DB] dark:hover:bg-[#323238] cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom account & preferences */}
      <div className="border-t border-[#E8E8E4] dark:border-[#27272C] p-3 space-y-2 shrink-0">
        {authError && (
          <p className="text-[11.5px] text-[#B91C1C] dark:text-[#FCA5A5] px-1 leading-snug">
            {authError}
          </p>
        )}

        {!authReady ? (
          <div className="h-10 rounded-xl bg-[#ECECE9] dark:bg-[#222226] animate-pulse" />
        ) : user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl px-1.5 py-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full object-cover shrink-0 border border-[#E2E2DC] dark:border-[#323238]"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F766E] text-white text-xs font-semibold shrink-0">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#18181B] dark:text-[#F2F2F4] truncate">
                  {user.displayName || 'Signed in'}
                </p>
                <p className="text-[11px] text-[#71717A] dark:text-[#8A8A93] truncate">
                  Synced across devices
                </p>
              </div>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={onOpenSettings}
                title="Preferences"
                aria-label="Open preferences"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#EAEAE6] dark:hover:bg-[#26262B] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#EAEAE6] dark:hover:bg-[#26262B] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onSignIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] dark:bg-[#F2F2F4] px-3 py-2 text-[13px] font-medium text-white dark:text-[#18181B] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">Sign in to sync chats</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#ECECE9] dark:hover:bg-[#242429] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Preferences & instructions</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      {open && <aside className="hidden md:flex h-full shrink-0">{sidebarContent}</aside>}

      {/* Mobile slide-over drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full shadow-xl">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}

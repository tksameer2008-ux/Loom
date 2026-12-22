import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ArrowDown,
  Check,
  ChevronDown,
  Download,
  Moon,
  PanelLeft,
  SquarePen,
  Sun,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  DEFAULT_PREFERENCES,
  MODEL_PRESETS,
  findPreset,
  type AssistantMode,
  type ChatMessage,
  type ConversationSummary,
  type ExplanationDepth,
  type GroundedSource,
  type ModelId,
  type PendingAttachment,
  type ThinkingLevel,
  type UserPreferences,
} from './lib/types';
import {
  clampTitle,
  deriveTitleFromPrompt,
  generateSafeId,
} from './lib/validation';
import {
  createConversationDoc,
  deleteConversationCascade,
  deleteMessageDoc,
  fetchConversations,
  fetchMessages,
  fetchUserPreferences,
  renameConversationDoc,
  saveMessageDoc,
  saveUserPreferences,
  togglePinConversationDoc,
  updateConversationMessageCountDoc,
  updateConversationModelDoc,
  updateMessageDoc,
} from './lib/chatStore';
import {
  generateChatTitle,
  streamChatCompletion,
  type OutgoingMessagePayload,
} from './lib/api';
import { LoomMark, Sidebar } from './components/Sidebar';
import { Composer } from './components/Composer';
import { MessageItem } from './components/MessageItem';
import { SettingsModal } from './components/SettingsModal';

const GUEST_CONVS_KEY = 'loom_guest_conversations_v1';
const GUEST_MSGS_KEY = 'loom_guest_messages_v1';
const GUEST_PREFS_KEY = 'loom_preferences_v1';
const ASSISTANT_MODE_KEY = 'loom_assistant_mode_v1';
const DOUBT_DEPTH_KEY = 'loom_doubt_depth_v1';

const STARTER_PROMPTS = [
  {
    title: 'Explain simply',
    prompt: 'Explain how transformer attention works using a clear everyday analogy.',
    webSearch: false,
  },
  {
    title: 'Write or review code',
    prompt: 'Write a clean TypeScript debounce hook for React and explain how to cancel it on unmount.',
    webSearch: false,
  },
  {
    title: 'Search the web',
    prompt: 'Summarize the most notable tech and science stories from this week with sources.',
    webSearch: true,
  },
  {
    title: 'Draft a crisp note',
    prompt: 'Draft a concise, friendly follow-up email after a product design review.',
    webSearch: false,
  },
];

const DOUBT_STARTER_PROMPTS = [
  {
    title: 'Math step-by-step',
    prompt: 'Why does the quadratic formula work? Show me step by step with a simple example.',
    webSearch: false,
  },
  {
    title: 'Science concept',
    prompt: 'What is the difference between speed, velocity, and acceleration?',
    webSearch: false,
  },
  {
    title: 'Coding doubt',
    prompt: 'Explain async/await vs Promises in JavaScript and when to use each.',
    webSearch: false,
  },
  {
    title: 'Grammar & writing',
    prompt: 'When should I use a semicolon instead of a comma or period?',
    webSearch: false,
  },
];

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage quota full or blocked
  }
}

function applyThemeClass(theme: UserPreferences['theme']): boolean {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);
  return isDark;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    readJsonStorage<UserPreferences>(GUEST_PREFS_KEY, DEFAULT_PREFERENCES)
  );
  const [isDark, setIsDark] = useState<boolean>(false);

  const [conversations, setConversations] = useState<ConversationSummary[]>(() =>
    readJsonStorage<ConversationSummary[]>(GUEST_CONVS_KEY, [])
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>(() =>
    readJsonStorage<Record<string, ChatMessage[]>>(GUEST_MSGS_KEY, {})
  );
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [model, setModel] = useState<ModelId>(preferences.defaultModel);
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>(
    preferences.defaultThinking
  );
  const [useWebSearch, setUseWebSearch] = useState<boolean>(
    preferences.webSearchDefault
  );
  const [assistantMode, setAssistantMode] = useState<AssistantMode>(() => {
    const saved = readJsonStorage<string>(ASSISTANT_MODE_KEY, 'doubt');
    return saved === 'chat' ? 'chat' : 'doubt';
  });
  const [doubtDepth, setDoubtDepth] = useState<ExplanationDepth>(() => {
    const saved = readJsonStorage<string>(DOUBT_DEPTH_KEY, 'moderate');
    return saved === 'simple' || saved === 'detailed' ? saved : 'moderate';
  });

  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);

  const activeMessages = activeId ? messagesByConv[activeId] ?? [] : [];
  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );
  const currentPreset = findPreset(model, thinkingLevel);

  // Sync theme to document root
  useEffect(() => {
    setIsDark(applyThemeClass(preferences.theme));
    if (preferences.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => setIsDark(applyThemeClass('system'));
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [preferences.theme]);

  // Close model dropdown on outside click
  useEffect(() => {
    if (!modelMenuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [modelMenuOpen]);

  // Persist guest mode state locally
  useEffect(() => {
    if (!authReady || user) return;
    writeJsonStorage(GUEST_CONVS_KEY, conversations);
  }, [conversations, authReady, user]);

  useEffect(() => {
    if (!authReady || user) return;
    const stripped: Record<string, ChatMessage[]> = {};
    for (const [cid, list] of Object.entries(messagesByConv)) {
      stripped[cid] = list.map(({ previewUrls: _omit, isStreaming: _s, ...rest }) => rest);
    }
    writeJsonStorage(GUEST_MSGS_KEY, stripped);
  }, [messagesByConv, authReady, user]);

  useEffect(() => {
    writeJsonStorage(GUEST_PREFS_KEY, preferences);
  }, [preferences]);

  useEffect(() => {
    writeJsonStorage(ASSISTANT_MODE_KEY, assistantMode);
  }, [assistantMode]);

  useEffect(() => {
    writeJsonStorage(DOUBT_DEPTH_KEY, doubtDepth);
  }, [doubtDepth]);

  // Auth listener & Firestore bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);

      if (nextUser) {
        try {
          const [remotePrefs, remoteConvs] = await Promise.all([
            fetchUserPreferences(nextUser.uid),
            fetchConversations(nextUser.uid),
          ]);
          setPreferences(remotePrefs);
          setModel(remotePrefs.defaultModel);
          setThinkingLevel(remotePrefs.defaultThinking);
          setUseWebSearch(remotePrefs.webSearchDefault);
          setConversations(remoteConvs);
          setMessagesByConv({});
          setActiveId(null);
        } catch {
          setSyncError('Could not load synced chats right now.');
        }
      } else {
        setConversations(readJsonStorage<ConversationSummary[]>(GUEST_CONVS_KEY, []));
        setMessagesByConv(readJsonStorage<Record<string, ChatMessage[]>>(GUEST_MSGS_KEY, {}));
        setActiveId(null);
      }
    });
    return unsubscribe;
  }, []);

  // Load messages when selecting a synced conversation
  useEffect(() => {
    if (!user || !activeId) return;
    if (messagesByConv[activeId] !== undefined) return;

    let cancelled = false;
    setLoadingMessages(true);
    fetchMessages(user.uid, activeId)
      .then((msgs) => {
        if (!cancelled) {
          setMessagesByConv((prev) => ({ ...prev, [activeId]: msgs }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSyncError('Could not load messages for this chat.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeId, messagesByConv]);

  // Scroll behavior
  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
  }, []);

  useEffect(() => {
    if (stickToBottomRef.current) {
      scrollToBottom(false);
    }
  }, [activeMessages.length, activeMessages[activeMessages.length - 1]?.content, activeMessages[activeMessages.length - 1]?.thought, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distance < 80;
    stickToBottomRef.current = atBottom;
    setShowScrollBottom(!atBottom && activeMessages.length > 0);
  };

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveId(null);
    setDraft('');
    setAttachments([]);
    setModel(preferences.defaultModel);
    setThinkingLevel(preferences.defaultThinking);
    setUseWebSearch(preferences.webSearchDefault);
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
  }, [preferences]);

  // Cmd/Ctrl+K shortcut for new chat
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewChat]);

  const handleSelectConversation = (id: string) => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveId(id);
    const conv = conversations.find((c) => c.id === id);
    if (conv) {
      setModel(conv.model);
      setThinkingLevel(conv.thinkingLevel);
    }
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError('Sign-in was canceled or blocked. Please try again.');
    }
  };

  const handleSignOut = async () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    try {
      await signOut(auth);
    } catch {
      setAuthError('Could not sign out right now.');
    }
  };

  const handleSavePreferences = (next: UserPreferences) => {
    setPreferences(next);
    if (!activeId) {
      setModel(next.defaultModel);
      setThinkingLevel(next.defaultThinking);
      setUseWebSearch(next.webSearchDefault);
    }
    if (user) {
      void saveUserPreferences(user.uid, next).catch(() => {
        setSyncError('Could not save preferences to your account.');
      });
    }
  };

  const handleToggleQuickTheme = () => {
    const nextTheme = isDark ? 'light' : 'dark';
    const nextPrefs: UserPreferences = { ...preferences, theme: nextTheme };
    setPreferences(nextPrefs);
    if (user) {
      void saveUserPreferences(user.uid, nextPrefs).catch(() => {
        // non-blocking
      });
    }
  };

  const handleSelectPreset = (nextModel: ModelId, nextThinking: ThinkingLevel) => {
    setModel(nextModel);
    setThinkingLevel(nextThinking);
    setModelMenuOpen(false);
    if (activeId) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeId
            ? { ...c, model: nextModel, thinkingLevel: nextThinking, updatedAt: Date.now() }
            : c
        )
      );
      if (user) {
        void updateConversationModelDoc(user.uid, activeId, nextModel, nextThinking).catch(() => {
          // non-blocking
        });
      }
    }
  };

  const handleRenameConversation = (id: string, rawTitle: string) => {
    const title = clampTitle(rawTitle);
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title, updatedAt: Date.now() } : c))
    );
    if (user) {
      void renameConversationDoc(user.uid, id, title).catch(() => {
        setSyncError('Could not rename chat.');
      });
    }
  };

  const handleTogglePin = (id: string, pinned: boolean) => {
    setConversations((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, pinned, updatedAt: Date.now() } : c))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt - a.updatedAt;
        })
    );
    if (user) {
      void togglePinConversationDoc(user.uid, id, pinned).catch(() => {
        setSyncError('Could not update pin state.');
      });
    }
  };

  const handleDeleteConversation = (id: string) => {
    if (activeId === id) {
      abortRef.current?.abort();
      setIsStreaming(false);
      setActiveId(null);
    }
    setConversations((prev) => prev.filter((c) => c.id !== id));
    setMessagesByConv((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (user) {
      void deleteConversationCascade(user.uid, id).catch(() => {
        setSyncError('Could not delete chat from your account.');
      });
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const runAssistantStream = useCallback(
    async (opts: {
      convId: string;
      historyPayload: OutgoingMessagePayload[];
      assistantMsgId: string;
      isUpdateExisting?: boolean;
      overrideWebSearch?: boolean;
      finalMessageCount: number;
    }) => {
      const {
        convId,
        historyPayload,
        assistantMsgId,
        isUpdateExisting,
        overrideWebSearch,
        finalMessageCount,
      } = opts;

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      stickToBottomRef.current = true;

      let accText = '';
      let accThought = '';
      const sourcesMap = new Map<string, GroundedSource>();
      let finalError: string | undefined;

      const syncStreamingState = (isDone: boolean) => {
        const sourcesArr = Array.from(sourcesMap.values());
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] ?? []).map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: accText,
                  thought: accThought || undefined,
                  sources: sourcesArr.length > 0 ? sourcesArr : undefined,
                  model,
                  isStreaming: !isDone,
                  error: finalError,
                }
              : m
          ),
        }));
      };

      await streamChatCompletion(
        {
          messages: historyPayload,
          model: assistantMode === 'doubt' ? 'gemini-helium' : model,
          thinkingLevel:
            assistantMode === 'doubt'
              ? doubtDepth === 'detailed'
                ? 'high'
                : doubtDepth === 'simple'
                  ? 'minimal'
                  : 'medium'
              : thinkingLevel,
          useWebSearch: overrideWebSearch ?? useWebSearch,
          customInstructions: preferences.customInstructions,
          assistantMode,
          depth: doubtDepth,
        },
        {
          onText: (chunk) => {
            accText += chunk;
            syncStreamingState(false);
          },
          onThought: (chunk) => {
            accThought += chunk;
            syncStreamingState(false);
          },
          onSources: (incomingSources) => {
            for (const s of incomingSources) {
              if (!sourcesMap.has(s.url) && sourcesMap.size < 20) {
                sourcesMap.set(s.url, s);
              }
            }
            syncStreamingState(false);
          },
          onError: (msg) => {
            finalError = msg;
            syncStreamingState(true);
          },
          onDone: () => {
            syncStreamingState(true);
          },
        },
        controller.signal
      );

      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
      syncStreamingState(true);

      // Persist completed assistant message to Firestore when signed in
      if (user && (accText.trim() || accThought.trim())) {
        const finalSources = Array.from(sourcesMap.values());
        try {
          if (isUpdateExisting) {
            await updateMessageDoc(user.uid, convId, assistantMsgId, {
              content: accText,
              thought: accThought || undefined,
              sources: finalSources,
              model,
            });
          } else {
            await saveMessageDoc(user.uid, {
              id: assistantMsgId,
              conversationId: convId,
              role: 'assistant',
              content: accText,
              thought: accThought || undefined,
              model,
              sources: finalSources.length > 0 ? finalSources : undefined,
              createdAt: Date.now(),
            });
            await updateConversationMessageCountDoc(user.uid, convId, finalMessageCount);
          }
        } catch {
          setSyncError('Response received, but could not save it to your account.');
        }
      }
    },
    [
      model,
      thinkingLevel,
      useWebSearch,
      preferences.customInstructions,
      user,
      assistantMode,
      doubtDepth,
    ]
  );

  const sendMessage = useCallback(
    async (
      rawText?: string,
      opts?: { webSearchOverride?: boolean; useCurrentAttachments?: boolean }
    ) => {
      if (isStreaming) return;
      const text = (rawText ?? draft).trim();
      const pendingAtts = opts?.useCurrentAttachments === false ? [] : attachments;
      if (!text && pendingAtts.length === 0) return;

      const isNew = !activeId;
      const convId = activeId ?? generateSafeId('conv');
      const now = Date.now();
      const initialTitle = deriveTitleFromPrompt(text);

      setDraft('');
      setAttachments([]);
      setSyncError(null);

      const userMsgId = generateSafeId('msg');
      const assistantMsgId = generateSafeId('msg');

      const userMsg: ChatMessage = {
        id: userMsgId,
        conversationId: convId,
        role: 'user',
        content: text,
        attachments:
          pendingAtts.length > 0
            ? pendingAtts.map((a) => ({ name: a.name, mimeType: a.mimeType }))
            : undefined,
        previewUrls:
          pendingAtts.length > 0 ? pendingAtts.map((a) => a.previewUrl) : undefined,
        createdAt: now,
      };

      const placeholderAssistant: ChatMessage = {
        id: assistantMsgId,
        conversationId: convId,
        role: 'assistant',
        content: '',
        model,
        createdAt: now + 1,
        isStreaming: true,
      };

      const priorMsgs = isNew ? [] : messagesByConv[convId] ?? [];

      if (isNew) {
        const newConv: ConversationSummary = {
          id: convId,
          title: initialTitle,
          model,
          thinkingLevel,
          pinned: false,
          messageCount: 2,
          createdAt: now,
          updatedAt: now,
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(convId);
      } else {
        setConversations((prev) =>
          prev
            .map((c) =>
              c.id === convId
                ? { ...c, messageCount: priorMsgs.length + 2, updatedAt: now }
                : c
            )
            .sort((a, b) => {
              if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
              return b.updatedAt - a.updatedAt;
            })
        );
      }

      setMessagesByConv((prev) => ({
        ...prev,
        [convId]: [...priorMsgs, userMsg, placeholderAssistant],
      }));

      // Create Firestore parent doc before message write (Master Gate invariant)
      if (user) {
        try {
          if (isNew) {
            await createConversationDoc(user.uid, {
              id: convId,
              title: initialTitle,
              model,
              thinkingLevel,
            });
          }
          await saveMessageDoc(user.uid, userMsg);
        } catch {
          setSyncError('Could not save your message to your account.');
        }
      }

      // Build multi-turn history payload
      const historyPayload: OutgoingMessagePayload[] = [
        ...priorMsgs
          .filter((m) => m.content.trim().length > 0 && !m.error)
          .map((m) => ({
            role: m.role,
            content: m.content,
          })),
        {
          role: 'user',
          content: text,
          attachments:
            pendingAtts.length > 0
              ? pendingAtts.map((a) => ({
                  name: a.name,
                  mimeType: a.mimeType,
                  data: a.data,
                }))
              : undefined,
        },
      ];

      // Kick off smart auto-titling for new chats in parallel
      if (isNew && text.length > 0) {
        void generateChatTitle(text).then((generated) => {
          if (!generated) return;
          const clean = clampTitle(generated);
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, title: clean } : c))
          );
          if (user) {
            void renameConversationDoc(user.uid, convId, clean).catch(() => {
              // non-blocking
            });
          }
        });
      }

      await runAssistantStream({
        convId,
        historyPayload,
        assistantMsgId,
        overrideWebSearch: opts?.webSearchOverride,
        finalMessageCount: priorMsgs.length + 2,
      });
    },
    [
      activeId,
      attachments,
      draft,
      isStreaming,
      messagesByConv,
      model,
      runAssistantStream,
      thinkingLevel,
      user,
    ]
  );

  const handleRegenerate = useCallback(async () => {
    if (!activeId || isStreaming) return;
    const list = messagesByConv[activeId] ?? [];
    if (list.length === 0) return;

    const lastIdx = list.length - 1;
    const last = list[lastIdx];
    const targetIsAssistant = last.role === 'assistant';
    const historySlice = targetIsAssistant ? list.slice(0, lastIdx) : list;
    if (historySlice.length === 0) return;

    const assistantMsgId = targetIsAssistant ? last.id : generateSafeId('msg');
    const updatedList: ChatMessage[] = [
      ...historySlice,
      {
        id: assistantMsgId,
        conversationId: activeId,
        role: 'assistant',
        content: '',
        model,
        createdAt: targetIsAssistant ? last.createdAt : Date.now(),
        isStreaming: true,
      },
    ];

    setMessagesByConv((prev) => ({ ...prev, [activeId]: updatedList }));

    const historyPayload: OutgoingMessagePayload[] = historySlice
      .filter((m) => m.content.trim().length > 0 && !m.error)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    await runAssistantStream({
      convId: activeId,
      historyPayload,
      assistantMsgId,
      isUpdateExisting: targetIsAssistant && Boolean(user),
      finalMessageCount: updatedList.length,
    });
  }, [activeId, isStreaming, messagesByConv, model, runAssistantStream, user]);

  const handleEditUserMessage = useCallback(
    async (messageId: string, newContent: string) => {
      if (!activeId || isStreaming) return;
      const list = messagesByConv[activeId] ?? [];
      const idx = list.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const removedAfter = list.slice(idx + 1);
      const updatedUserMsg: ChatMessage = { ...list[idx], content: newContent };
      const assistantMsgId = generateSafeId('msg');
      const nextList: ChatMessage[] = [
        ...list.slice(0, idx),
        updatedUserMsg,
        {
          id: assistantMsgId,
          conversationId: activeId,
          role: 'assistant',
          content: '',
          model,
          createdAt: Date.now(),
          isStreaming: true,
        },
      ];

      setMessagesByConv((prev) => ({ ...prev, [activeId]: nextList }));

      if (user) {
        try {
          await updateMessageDoc(user.uid, activeId, messageId, {
            content: newContent,
          });
          await Promise.all(
            removedAfter.map((m) => deleteMessageDoc(user.uid, activeId, m.id))
          );
        } catch {
          setSyncError('Could not update edited message history.');
        }
      }

      const historyPayload: OutgoingMessagePayload[] = nextList
        .slice(0, idx + 1)
        .filter((m) => m.content.trim().length > 0 && !m.error)
        .map((m) => ({ role: m.role, content: m.content }));

      await runAssistantStream({
        convId: activeId,
        historyPayload,
        assistantMsgId,
        finalMessageCount: nextList.length,
      });
    },
    [activeId, isStreaming, messagesByConv, model, runAssistantStream, user]
  );

  const handleExportMarkdown = () => {
    if (!activeConversation || activeMessages.length === 0) return;
    const lines: string[] = [`# ${activeConversation.title}`, ''];
    for (const m of activeMessages) {
      lines.push(m.role === 'user' ? '## You' : '## Loom');
      lines.push('');
      lines.push(m.content);
      if (m.sources && m.sources.length > 0) {
        lines.push('');
        lines.push('Sources:');
        for (const s of m.sources) {
          lines.push(`- [${s.title}](${s.url})`);
        }
      }
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'loom-chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lastAssistantId = useMemo(() => {
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      if (activeMessages[i].role === 'assistant') return activeMessages[i].id;
    }
    return null;
  }, [activeMessages]);

  const isEmptyState = !activeId && activeMessages.length === 0;
  const visibleStarters = assistantMode === 'doubt' ? DOUBT_STARTER_PROMPTS : STARTER_PROMPTS;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#FFFFFF] dark:bg-[#141416] text-[#18181B] dark:text-[#F2F2F4]">
      <Sidebar
        open={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        onCollapseDesktop={() => setSidebarOpen(false)}
        conversations={conversations}
        activeId={activeId}
        onSelect={handleSelectConversation}
        onNewChat={handleNewChat}
        onRename={handleRenameConversation}
        onTogglePin={handleTogglePin}
        onDelete={handleDeleteConversation}
        user={user}
        authReady={authReady}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        onOpenSettings={() => setSettingsOpen(true)}
        authError={authError}
      />

      {/* Main chat pane */}
      <main className="relative flex flex-1 min-w-0 flex-col h-full">
        {/* Clean single-row top bar */}
        <header className="flex h-[54px] items-center justify-between gap-4 px-3 md:px-4 shrink-0 border-b border-transparent">
          <div className="flex items-center gap-1.5 min-w-0">
            {!sidebarOpen && (
              <>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open sidebar"
                  title="Open sidebar"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#222227] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer shrink-0"
                >
                  <PanelLeft className="h-[18px] w-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={handleNewChat}
                  aria-label="New chat"
                  title="New chat"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#222227] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer shrink-0"
                >
                  <SquarePen className="h-[17px] w-[17px]" />
                </button>
              </>
            )}

            {/* Mode selector dropdown */}
            <div ref={modelMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setModelMenuOpen((v) => !v)}
                aria-haspopup="listbox"
                aria-expanded={modelMenuOpen}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[14.5px] font-semibold text-[#18181B] dark:text-[#F2F2F4] hover:bg-[#F2F2F0] dark:hover:bg-[#222227] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="font-display">{currentPreset.label}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#7A7A82]" />
              </button>

              {modelMenuOpen && (
                <div
                  role="listbox"
                  className="absolute left-0 top-full mt-1.5 z-40 w-[264px] rounded-xl border border-[#E4E4DF] dark:border-[#2E2E35] bg-[#FFFFFF] dark:bg-[#1E1E22] p-1.5 shadow-lg"
                >
                  {MODEL_PRESETS.map((preset) => {
                    const selected = preset.id === currentPreset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() =>
                          handleSelectPreset(preset.model, preset.thinkingLevel)
                        }
                        className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#F2F2F0] dark:bg-[#292930]'
                            : 'hover:bg-[#F7F7F5] dark:hover:bg-[#25252B]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-[#18181B] dark:text-[#F2F2F4]">
                            {preset.label}
                          </div>
                          <div className="text-[11.5px] text-[#63636B] dark:text-[#9C9CA6] leading-snug mt-0.5">
                            {preset.description}
                          </div>
                        </div>
                        {selected && (
                          <Check className="h-4 w-4 shrink-0 mt-0.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-1 shrink-0">
            {activeMessages.length > 0 && (
              <button
                type="button"
                onClick={handleExportMarkdown}
                title="Export chat as Markdown"
                aria-label="Export chat as Markdown"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#222227] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
              >
                <Download className="h-[17px] w-[17px]" />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleQuickTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#222227] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="h-[17px] w-[17px]" /> : <Moon className="h-[17px] w-[17px]" />}
            </button>
          </div>
        </header>

        {syncError && (
          <div className="mx-auto mt-1 max-w-[740px] w-full px-4">
            <div className="flex items-center justify-between gap-3 rounded-lg bg-[#FEF2F2] dark:bg-[#29181A] border border-[#FECACA] dark:border-[#5C262B] px-3 py-2 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Viewport content */}
        {isEmptyState ? (
          <div className="flex flex-1 flex-col items-center justify-center px-4 pb-16 overflow-y-auto loom-scroll">
            <div className="w-full max-w-[740px] flex flex-col items-center">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#E6E6E2] dark:border-[#2C2C32] bg-[#FAF9F7] dark:bg-[#1C1C20] text-[#0F766E] dark:text-[#2DD4BF]">
                <LoomMark className="h-5 w-5" />
              </div>
              <h1
                className="mb-2 text-center font-display text-[clamp(1.75rem,3.4vw,2.35rem)] font-semibold tracking-tight text-[#18181B] dark:text-[#F2F2F4] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {assistantMode === 'doubt'
                  ? 'What doubt can I clear up?'
                  : 'Where should we start?'}
              </h1>
              <p className="mb-6 text-center text-sm text-[#63636B] dark:text-[#9C9CA6]">
                {assistantMode === 'doubt'
                  ? `Step-by-step explanations in ${doubtDepth} depth — type a question or attach a photo.`
                  : 'Ask anything, search the web, or attach an image.'}
              </p>

              <Composer
                value={draft}
                onChange={setDraft}
                onSubmit={() => void sendMessage()}
                onStop={handleStop}
                isStreaming={isStreaming}
                useWebSearch={useWebSearch}
                onToggleWebSearch={() => setUseWebSearch((v) => !v)}
                assistantMode={assistantMode}
                onToggleAssistantMode={() =>
                  setAssistantMode((m) => (m === 'doubt' ? 'chat' : 'doubt'))
                }
                depth={doubtDepth}
                onChangeDepth={setDoubtDepth}
                attachments={attachments}
                onAddAttachments={(added) => setAttachments((prev) => [...prev, ...added])}
                onRemoveAttachment={(id) =>
                  setAttachments((prev) => prev.filter((a) => a.id !== id))
                }
                hasCustomInstructions={Boolean(preferences.customInstructions.trim())}
                onOpenSettings={() => setSettingsOpen(true)}
                autoFocus
                centered
              />

              <div className="mt-5 grid w-full grid-cols-1 sm:grid-cols-2 gap-2.5">
                {visibleStarters.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => {
                      if (item.webSearch) setUseWebSearch(true);
                      void sendMessage(item.prompt, {
                        webSearchOverride: item.webSearch,
                        useCurrentAttachments: false,
                      });
                    }}
                    className="group rounded-xl border border-[#EAEAE5] dark:border-[#28282E] bg-transparent px-4 py-3 text-left hover:bg-[#F7F7F5] dark:hover:bg-[#1B1B1F] hover:border-[#DCDCD6] dark:hover:border-[#34343C] transition-colors cursor-pointer"
                  >
                    <div className="text-[13.5px] font-medium text-[#18181B] dark:text-[#F2F2F4]">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-[#71717A] dark:text-[#8E8E98] line-clamp-1">
                      {item.prompt}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Scrollable messages */}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto loom-scroll px-4 md:px-6 pt-4 pb-8"
            >
              <div className="mx-auto max-w-[740px] space-y-7">
                {loadingMessages ? (
                  <div className="space-y-6 pt-4">
                    <div className="flex justify-end">
                      <div className="h-10 w-52 rounded-2xl bg-[#F2F2F0] dark:bg-[#232328] animate-pulse" />
                    </div>
                    <div className="space-y-2.5 max-w-[85%]">
                      <div className="h-4 w-full rounded bg-[#F2F2F0] dark:bg-[#232328] animate-pulse" />
                      <div className="h-4 w-5/6 rounded bg-[#F2F2F0] dark:bg-[#232328] animate-pulse" />
                      <div className="h-4 w-2/3 rounded bg-[#F2F2F0] dark:bg-[#232328] animate-pulse" />
                    </div>
                  </div>
                ) : (
                  activeMessages.map((msg) => (
                    <MessageItem
                      key={msg.id}
                      message={msg}
                      isLastAssistant={msg.id === lastAssistantId}
                      onRegenerate={() => void handleRegenerate()}
                      onEditUserMessage={(id, text) => void handleEditUserMessage(id, text)}
                      showDoubtFollowUps={assistantMode === 'doubt'}
                      onQuickFollowUp={(prompt) =>
                        void sendMessage(prompt, { useCurrentAttachments: false })
                      }
                    />
                  ))
                )}
              </div>
            </div>

            {/* Scroll-to-bottom affordance */}
            {showScrollBottom && (
              <div className="pointer-events-none flex justify-center -mt-12 mb-3 z-20">
                <button
                  type="button"
                  onClick={() => scrollToBottom(true)}
                  aria-label="Scroll to latest message"
                  className="pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DFDFDA] dark:border-[#32323A] bg-[#FFFFFF] dark:bg-[#1E1E22] text-[#48484F] dark:text-[#DCDCDE] shadow-md hover:bg-[#F7F7F5] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Bottom docked composer */}
            <div className="shrink-0 px-4 md:px-6 pb-3 pt-1 bg-[#FFFFFF] dark:bg-[#141416]">
              <Composer
                value={draft}
                onChange={setDraft}
                onSubmit={() => void sendMessage()}
                onStop={handleStop}
                isStreaming={isStreaming}
                useWebSearch={useWebSearch}
                onToggleWebSearch={() => setUseWebSearch((v) => !v)}
                assistantMode={assistantMode}
                onToggleAssistantMode={() =>
                  setAssistantMode((m) => (m === 'doubt' ? 'chat' : 'doubt'))
                }
                depth={doubtDepth}
                onChangeDepth={setDoubtDepth}
                attachments={attachments}
                onAddAttachments={(added) => setAttachments((prev) => [...prev, ...added])}
                onRemoveAttachment={(id) =>
                  setAttachments((prev) => prev.filter((a) => a.id !== id))
                }
                hasCustomInstructions={Boolean(preferences.customInstructions.trim())}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </div>
          </>
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        preferences={preferences}
        onSave={handleSavePreferences}
        isSignedIn={Boolean(user)}
      />
    </div>
  );
}

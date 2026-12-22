import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_PREFERENCES,
  type AttachmentMeta,
  type ChatMessage,
  type ConversationSummary,
  type GroundedSource,
  type ModelId,
  type ThinkingLevel,
  type UserPreferences,
} from './types';
import {
  clampContent,
  clampInstructions,
  clampThought,
  clampTitle,
  isValidId,
  MAX_MESSAGE_COUNT,
  sanitizeAttachmentsMeta,
  sanitizeModel,
  sanitizeSources,
  sanitizeTheme,
  sanitizeThinking,
} from './validation';

function tsToMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function fetchUserPreferences(uid: string): Promise<UserPreferences> {
  if (!isValidId(uid)) return DEFAULT_PREFERENCES;
  const path = `users/${uid}/settings/preferences`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'preferences'));
    if (!snap.exists()) return DEFAULT_PREFERENCES;
    const data = snap.data();
    return {
      customInstructions:
        typeof data.customInstructions === 'string'
          ? clampInstructions(data.customInstructions)
          : '',
      defaultModel: sanitizeModel(String(data.defaultModel ?? '')),
      defaultThinking: sanitizeThinking(String(data.defaultThinking ?? '')),
      webSearchDefault: data.webSearchDefault === true,
      theme: sanitizeTheme(String(data.theme ?? 'system')),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(uid: string, prefs: UserPreferences): Promise<void> {
  if (!isValidId(uid)) return;
  const path = `users/${uid}/settings/preferences`;
  const payload = {
    ownerId: uid,
    customInstructions: clampInstructions(prefs.customInstructions),
    defaultModel: sanitizeModel(prefs.defaultModel),
    defaultThinking: sanitizeThinking(prefs.defaultThinking),
    webSearchDefault: Boolean(prefs.webSearchDefault),
    theme: sanitizeTheme(prefs.theme),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'settings', 'preferences'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchConversations(uid: string): Promise<ConversationSummary[]> {
  if (!isValidId(uid)) return [];
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const list: ConversationSummary[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: clampTitle(String(data.title ?? 'New chat')),
        model: sanitizeModel(String(data.model ?? '')),
        thinkingLevel: sanitizeThinking(String(data.thinkingLevel ?? '')),
        pinned: data.pinned === true,
        messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
        createdAt: tsToMillis(data.createdAt),
        updatedAt: tsToMillis(data.updatedAt),
      };
    });
    return list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createConversationDoc(
  uid: string,
  conv: {
    id: string;
    title: string;
    model: ModelId;
    thinkingLevel: ThinkingLevel;
  }
): Promise<void> {
  if (!isValidId(uid) || !isValidId(conv.id)) return;
  const path = `users/${uid}/conversations/${conv.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conv.id), {
      ownerId: uid,
      title: clampTitle(conv.title),
      model: sanitizeModel(conv.model),
      thinkingLevel: sanitizeThinking(conv.thinkingLevel),
      pinned: false,
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameConversationDoc(
  uid: string,
  convId: string,
  title: string
): Promise<void> {
  if (!isValidId(uid) || !isValidId(convId)) return;
  const path = `users/${uid}/conversations/${convId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', convId), {
      title: clampTitle(title),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePinConversationDoc(
  uid: string,
  convId: string,
  pinned: boolean
): Promise<void> {
  if (!isValidId(uid) || !isValidId(convId)) return;
  const path = `users/${uid}/conversations/${convId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', convId), {
      pinned: Boolean(pinned),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateConversationModelDoc(
  uid: string,
  convId: string,
  model: ModelId,
  thinkingLevel: ThinkingLevel
): Promise<void> {
  if (!isValidId(uid) || !isValidId(convId)) return;
  const path = `users/${uid}/conversations/${convId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', convId), {
      model: sanitizeModel(model),
      thinkingLevel: sanitizeThinking(thinkingLevel),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateConversationMessageCountDoc(
  uid: string,
  convId: string,
  messageCount: number
): Promise<void> {
  if (!isValidId(uid) || !isValidId(convId)) return;
  const path = `users/${uid}/conversations/${convId}`;
  const safeCount = Math.max(0, Math.min(MAX_MESSAGE_COUNT, Math.floor(messageCount)));
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', convId), {
      messageCount: safeCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchMessages(uid: string, convId: string): Promise<ChatMessage[]> {
  if (!isValidId(uid) || !isValidId(convId)) return [];
  const path = `users/${uid}/conversations/${convId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', convId, 'messages'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    const msgs: ChatMessage[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        conversationId: convId,
        role: data.role === 'assistant' ? 'assistant' : 'user',
        content: typeof data.content === 'string' ? data.content : '',
        thought: typeof data.thought === 'string' ? data.thought : undefined,
        model: typeof data.model === 'string' ? data.model : undefined,
        sources: Array.isArray(data.sources) ? (data.sources as GroundedSource[]) : undefined,
        attachments: Array.isArray(data.attachments)
          ? (data.attachments as AttachmentMeta[])
          : undefined,
        createdAt: tsToMillis(data.createdAt),
      };
    });
    return msgs.sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMessageDoc(uid: string, message: ChatMessage): Promise<void> {
  if (!isValidId(uid) || !isValidId(message.conversationId) || !isValidId(message.id)) return;
  const path = `users/${uid}/conversations/${message.conversationId}/messages/${message.id}`;

  const payload: Record<string, unknown> = {
    ownerId: uid,
    conversationId: message.conversationId,
    role: message.role,
    content: clampContent(message.content),
    createdAt: serverTimestamp(),
  };

  if (message.thought && message.thought.trim()) {
    payload.thought = clampThought(message.thought);
  }
  if (message.model && message.model.trim()) {
    payload.model = message.model.slice(0, 64);
  }
  const sources = sanitizeSources(message.sources);
  if (sources.length > 0) {
    payload.sources = sources;
  }
  const attachments = sanitizeAttachmentsMeta(message.attachments);
  if (attachments.length > 0) {
    payload.attachments = attachments;
  }

  try {
    await setDoc(
      doc(db, 'users', uid, 'conversations', message.conversationId, 'messages', message.id),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMessageDoc(
  uid: string,
  convId: string,
  messageId: string,
  updates: {
    content: string;
    thought?: string;
    sources?: GroundedSource[];
    model?: string;
  }
): Promise<void> {
  if (!isValidId(uid) || !isValidId(convId) || !isValidId(messageId)) return;
  const path = `users/${uid}/conversations/${convId}/messages/${messageId}`;
  const payload: Record<string, unknown> = {
    content: clampContent(updates.content),
  };
  if (updates.thought !== undefined) {
    payload.thought = clampThought(updates.thought);
  }
  if (updates.sources !== undefined) {
    payload.sources = sanitizeSources(updates.sources);
  }
  if (updates.model !== undefined) {
    payload.model = updates.model.slice(0, 64);
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', convId, 'messages', messageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessageDoc(
  uid: string,
  convId: string,
  messageId: string
): Promise<void> {
  if (!isValidId(uid) || !isValidId(convId) || !isValidId(messageId)) return;
  const path = `users/${uid}/conversations/${convId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', convId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteConversationCascade(uid: string, convId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(convId)) return;
  const path = `users/${uid}/conversations/${convId}`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', convId, 'messages'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'conversations', convId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

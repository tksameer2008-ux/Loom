import type { AttachmentMeta, GroundedSource, ModelId, ThemeMode, ThinkingLevel } from './types';

// Constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const MAX_ID_LEN = 128;
export const MAX_TITLE_LEN = 120;
export const MAX_CONTENT_LEN = 50000;
export const MAX_THOUGHT_LEN = 16000;
export const MAX_INSTRUCTIONS_LEN = 2000;
export const MAX_MODEL_LEN = 64;
export const MAX_SOURCES = 20;
export const MAX_SOURCE_URL_LEN = 1024;
export const MAX_SOURCE_TITLE_LEN = 240;
export const MAX_ATTACHMENTS = 4;
export const MAX_ATTACHMENT_NAME_LEN = 200;
export const MAX_ATTACHMENT_MIME_LEN = 64;
export const MAX_MESSAGE_COUNT = 5000;

export function isValidId(id: string): boolean {
  return id.length >= 1 && id.length <= MAX_ID_LEN && ID_PATTERN.test(id);
}

export function generateSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  const raw = `${prefix}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return raw.slice(0, MAX_ID_LEN);
}

export function clampTitle(title: string): string {
  const cleaned = title.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New chat';
  return cleaned.slice(0, MAX_TITLE_LEN);
}

export function clampContent(content: string): string {
  return content.slice(0, MAX_CONTENT_LEN);
}

export function clampThought(thought: string): string {
  return thought.slice(0, MAX_THOUGHT_LEN);
}

export function clampInstructions(instructions: string): string {
  return instructions.slice(0, MAX_INSTRUCTIONS_LEN);
}

export function sanitizeModel(model: string): ModelId {
  return model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-helium';
}

export function sanitizeThinking(level: string): ThinkingLevel {
  if (level === 'minimal' || level === 'medium' || level === 'high') return level;
  return 'medium';
}

export function sanitizeTheme(theme: string): ThemeMode {
  if (theme === 'light' || theme === 'dark' || theme === 'system') return theme;
  return 'system';
}

export function sanitizeSources(sources?: GroundedSource[]): GroundedSource[] {
  if (!Array.isArray(sources)) return [];
  const seen = new Set<string>();
  const out: GroundedSource[] = [];
  for (const s of sources) {
    if (out.length >= MAX_SOURCES) break;
    if (!s || typeof s.url !== 'string' || !s.url.startsWith('http')) continue;
    const url = s.url.slice(0, MAX_SOURCE_URL_LEN);
    if (seen.has(url)) continue;
    seen.add(url);
    const title = (typeof s.title === 'string' && s.title.trim() ? s.title.trim() : url).slice(
      0,
      MAX_SOURCE_TITLE_LEN
    );
    out.push({ url, title });
  }
  return out;
}

export function sanitizeAttachmentsMeta(attachments?: AttachmentMeta[]): AttachmentMeta[] {
  if (!Array.isArray(attachments)) return [];
  return attachments.slice(0, MAX_ATTACHMENTS).map((a) => ({
    name: (a.name || 'image').slice(0, MAX_ATTACHMENT_NAME_LEN),
    mimeType: (a.mimeType || 'image/png').slice(0, MAX_ATTACHMENT_MIME_LEN),
  }));
}

export function deriveTitleFromPrompt(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Image conversation';
  return cleaned.length > 52 ? `${cleaned.slice(0, 49).trim()}...` : cleaned;
}

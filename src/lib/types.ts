export type ModelId = 'gemini-helium' | 'gemini-3.5-flash-lite';
export type ThinkingLevel = 'minimal' | 'medium' | 'high';
export type ThemeMode = 'light' | 'dark' | 'system';
export type MessageRole = 'user' | 'assistant';
export type AssistantMode = 'chat' | 'doubt';
export type ExplanationDepth = 'simple' | 'moderate' | 'detailed';

export const DEPTH_OPTIONS: Array<{
  id: ExplanationDepth;
  label: string;
  description: string;
}> = [
  { id: 'simple', label: 'Simple', description: 'Everyday analogies & easy words' },
  { id: 'moderate', label: 'Moderate', description: 'Balanced steps & worked example' },
  { id: 'detailed', label: 'Detailed', description: 'Full reasoning & edge cases' },
];

export interface ModelPreset {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  model: ModelId;
  thinkingLevel: ThinkingLevel;
}

export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'balanced',
    label: 'Loom Balanced',
    shortLabel: 'Balanced',
    description: 'Strong everyday reasoning and crisp writing',
    model: 'gemini-helium',
    thinkingLevel: 'medium',
  },
  {
    id: 'think',
    label: 'Loom Think',
    shortLabel: 'Think',
    description: 'Deeper step-by-step analysis for hard problems',
    model: 'gemini-helium',
    thinkingLevel: 'high',
  },
  {
    id: 'fast',
    label: 'Loom Fast',
    shortLabel: 'Fast',
    description: 'Quick answers and rapid back-and-forth',
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'minimal',
  },
];

export interface GroundedSource {
  url: string;
  title: string;
}

export interface AttachmentMeta {
  name: string;
  mimeType: string;
}

export interface PendingAttachment extends AttachmentMeta {
  id: string;
  data: string; // base64 without data URL prefix (session-only)
  previewUrl: string; // object URL or data URL for local preview
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  thought?: string;
  model?: string;
  sources?: GroundedSource[];
  attachments?: AttachmentMeta[];
  previewUrls?: string[]; // session-only local image previews
  createdAt: number;
  isStreaming?: boolean;
  error?: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  model: ModelId;
  thinkingLevel: ThinkingLevel;
  pinned: boolean;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface UserPreferences {
  customInstructions: string;
  defaultModel: ModelId;
  defaultThinking: ThinkingLevel;
  webSearchDefault: boolean;
  theme: ThemeMode;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  customInstructions: '',
  defaultModel: 'gemini-helium',
  defaultThinking: 'medium',
  webSearchDefault: false,
  theme: 'system',
};

export function findPreset(model: ModelId, thinkingLevel: ThinkingLevel): ModelPreset {
  return (
    MODEL_PRESETS.find((p) => p.model === model && p.thinkingLevel === thinkingLevel) ??
    (model === 'gemini-3.5-flash-lite' ? MODEL_PRESETS[2] : MODEL_PRESETS[0])
  );
}

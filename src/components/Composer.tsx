import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, BookOpen, Globe, ImagePlus, Mic, MicOff, Square, X } from 'lucide-react';
import {
  DEPTH_OPTIONS,
  type AssistantMode,
  type ExplanationDepth,
  type PendingAttachment,
} from '../lib/types';
import { MAX_ATTACHMENTS } from '../lib/validation';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
}

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB per image

interface ComposerProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  isStreaming: boolean;
  useWebSearch: boolean;
  onToggleWebSearch: () => void;
  assistantMode: AssistantMode;
  onToggleAssistantMode: () => void;
  depth: ExplanationDepth;
  onChangeDepth: (next: ExplanationDepth) => void;
  attachments: PendingAttachment[];
  onAddAttachments: (next: PendingAttachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  hasCustomInstructions: boolean;
  onOpenSettings: () => void;
  autoFocus?: boolean;
  centered?: boolean;
}

function readFileAsBase64(file: File): Promise<{ data: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Invalid image file'));
        return;
      }
      resolve({
        data: result.slice(commaIdx + 1),
        previewUrl: result,
      });
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  useWebSearch,
  onToggleWebSearch,
  assistantMode,
  onToggleAssistantMode,
  depth,
  onChangeDepth,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  hasCustomInstructions,
  onOpenSettings,
  autoFocus,
  centered,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const [attachError, setAttachError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const supportsSpeech =
    typeof window !== 'undefined' &&
    Boolean(
      (window as SpeechWindow).SpeechRecognition ||
        (window as SpeechWindow).webkitSpeechRecognition
    );

  // Auto-resize textarea height cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, centered ? 56 : 44), 220);
    el.style.height = `${nextHeight}px`;
  }, [value, centered]);

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const processFiles = async (fileList: FileList | File[]) => {
    setAttachError(null);
    const remaining = MAX_ATTACHMENTS - attachments.length;
    if (remaining <= 0) {
      setAttachError(`You can attach up to ${MAX_ATTACHMENTS} images per message.`);
      return;
    }

    const candidates = Array.from(fileList).slice(0, remaining);
    const added: PendingAttachment[] = [];

    for (const file of candidates) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setAttachError('Only PNG, JPEG, and WebP images are supported.');
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setAttachError('Images must be 4 MB or smaller.');
        continue;
      }
      try {
        const { data, previewUrl } = await readFileAsBase64(file);
        added.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: file.name || 'pasted-image.png',
          mimeType: file.type,
          data,
          previewUrl,
        });
      } catch {
        setAttachError('Could not read one of the selected images.');
      }
    }

    if (added.length > 0) {
      onAddAttachments(added);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void processFiles(files);
    }
  };

  const toggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const w = window as SpeechWindow;
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const baseText = value.trim() ? `${value.trim()} ` : '';
    const rec = new SpeechCtor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0]?.transcript ?? '';
      }
      onChange(`${baseText}${transcript}`);
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  return (
    <div className="w-full max-w-[740px] mx-auto">
      <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#2E2E35] bg-[#FFFFFF] dark:bg-[#1D1D21] shadow-[0_2px_12px_rgba(24,24,27,0.04)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.28)] focus-within:border-[#B9B9B2] dark:focus-within:border-[#46464F] transition-colors">
        {/* Image attachment thumbnails */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative group h-16 w-16 rounded-xl overflow-hidden border border-[#E6E6E2] dark:border-[#32323A]"
              >
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label={`Remove ${att.name}`}
                  className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black transition-colors cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={
            assistantMode === 'doubt'
              ? 'Ask a doubt, paste a problem, or attach a photo…'
              : 'Message Loom…'
          }
          aria-label={assistantMode === 'doubt' ? 'Ask a doubt' : 'Message Loom'}
          className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15.5px] leading-relaxed text-[#18181B] dark:text-[#F2F2F4] placeholder:text-[#8A8A93] dark:placeholder:text-[#71717A] focus:outline-none loom-scroll"
        />

        {attachError && (
          <div className="px-4 pb-1 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
            {attachError}
          </div>
        )}

        {/* Controls row */}
        <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  void processFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image"
              aria-label="Attach image"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#28282E] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer shrink-0"
            >
              <ImagePlus className="h-[17px] w-[17px]" />
            </button>

            <button
              type="button"
              onClick={onToggleAssistantMode}
              aria-pressed={assistantMode === 'doubt'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                assistantMode === 'doubt'
                  ? 'bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF]'
                  : 'text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#28282E] hover:text-[#18181B] dark:hover:text-[#F2F2F4]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Doubt mode</span>
            </button>

            {assistantMode === 'doubt' && (
              <div
                role="group"
                aria-label="Explanation depth"
                className="inline-flex items-center rounded-lg bg-[#F3F3F0] dark:bg-[#25252B] p-0.5 shrink-0"
              >
                {DEPTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.description}
                    onClick={() => onChangeDepth(opt.id)}
                    className={`rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      depth === opt.id
                        ? 'bg-[#FFFFFF] dark:bg-[#161619] text-[#18181B] dark:text-[#F2F2F4] shadow-xs'
                        : 'text-[#63636B] dark:text-[#9C9CA6] hover:text-[#18181B] dark:hover:text-[#F2F2F4]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onToggleWebSearch}
              aria-pressed={useWebSearch}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                useWebSearch
                  ? 'bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF]'
                  : 'text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#28282E] hover:text-[#18181B] dark:hover:text-[#F2F2F4]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Web search</span>
            </button>

            {hasCustomInstructions && assistantMode !== 'doubt' && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="hidden md:inline-flex h-8 items-center px-2 text-xs text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Custom instructions on
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {supportsSpeech && !isStreaming && (
              <button
                type="button"
                onClick={toggleVoice}
                aria-label={isListening ? 'Stop voice input' : 'Voice input'}
                title={isListening ? 'Stop voice input' : 'Voice input'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  isListening
                    ? 'bg-[#DC2626]/10 text-[#DC2626] dark:bg-[#F87171]/15 dark:text-[#FCA5A5]'
                    : 'text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#28282E] hover:text-[#18181B] dark:hover:text-[#F2F2F4]'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating"
                title="Stop generating"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#18181B] dark:bg-[#F2F2F4] text-white dark:text-[#18181B] hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={!canSend}
                aria-label="Send message"
                title="Send message"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                  canSend
                    ? 'bg-[#18181B] dark:bg-[#F2F2F4] text-white dark:text-[#18181B] hover:opacity-90 cursor-pointer'
                    : 'bg-[#ECECE9] dark:bg-[#28282E] text-[#A1A1AA] dark:text-[#55555E] cursor-not-allowed'
                }`}
              >
                <ArrowUp className="h-4 w-4 stroke-[2.2]" />
              </button>
            )}
          </div>
        </div>
      </div>

      {!centered && (
        <p className="mt-2 text-center text-[11.5px] text-[#8A8A93] dark:text-[#71717A]">
          Loom can make mistakes. Verify important details.
        </p>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Pencil,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import type { ChatMessage } from '../lib/types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { LoomMark } from './Sidebar';

interface MessageItemProps {
  message: ChatMessage;
  isLastAssistant: boolean;
  onRegenerate: () => void;
  onEditUserMessage: (messageId: string, newContent: string) => void;
  showDoubtFollowUps?: boolean;
  onQuickFollowUp?: (prompt: string) => void;
}

const DOUBT_FOLLOW_UPS = [
  { label: 'Simpler analogy', prompt: 'Explain that again using a simpler everyday analogy.' },
  { label: 'Another example', prompt: 'Give me one more worked example to practice this concept.' },
  { label: 'Quiz me', prompt: 'Give me one short practice question to test my understanding, and wait for my answer.' },
  { label: 'Common mistakes', prompt: 'What are the most common mistakes learners make with this?' },
];

export const MessageItem = React.memo(function MessageItem({
  message,
  isLastAssistant,
  onRegenerate,
  onEditUserMessage,
  showDoubtFollowUps,
  onQuickFollowUp,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [showThought, setShowThought] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftEdit, setDraftEdit] = useState(message.content);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const plain = message.content
      .replace(/```[\s\S]*?```/g, 'Code block omitted.')
      .replace(/[#*_`>~[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const utter = new SpeechSynthesisUtterance(plain);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  if (message.role === 'user') {
    if (isEditing) {
      return (
        <div className="flex justify-end">
          <div className="w-full max-w-[85%] rounded-2xl border border-[#0F766E] dark:border-[#2DD4BF] bg-[#F7F7F5] dark:bg-[#222227] p-3">
            <textarea
              autoFocus
              rows={Math.min(Math.max(draftEdit.split('\n').length, 2), 10)}
              value={draftEdit}
              onChange={(e) => setDraftEdit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsEditing(false);
                  setDraftEdit(message.content);
                }
              }}
              className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#18181B] dark:text-[#F2F2F4] focus:outline-none loom-scroll"
            />
            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setDraftEdit(message.content);
                }}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#EAEAE6] dark:hover:bg-[#2D2D34] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const trimmed = draftEdit.trim();
                  if (trimmed) {
                    setIsEditing(false);
                    onEditUserMessage(message.id, trimmed);
                  }
                }}
                className="rounded-lg bg-[#18181B] dark:bg-[#F2F2F4] px-3 py-1.5 text-xs font-medium text-white dark:text-[#18181B] hover:opacity-90 cursor-pointer"
              >
                Save & resend
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="group flex flex-col items-end gap-1.5">
        {/* Session image previews or persisted attachment names */}
        {message.previewUrls && message.previewUrls.length > 0 ? (
          <div className="flex flex-wrap justify-end gap-2 max-w-[80%]">
            {message.previewUrls.map((url, idx) => (
              <img
                key={`${message.id}-img-${idx}`}
                src={url}
                alt={message.attachments?.[idx]?.name || 'Attached image'}
                className="max-h-52 max-w-[260px] rounded-xl object-cover border border-[#E6E6E2] dark:border-[#2E2E35]"
              />
            ))}
          </div>
        ) : (
          message.attachments &&
          message.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2 text-xs text-[#63636B] dark:text-[#A1A1AA]">
              {message.attachments.map((att, idx) => (
                <span
                  key={`${message.id}-meta-${idx}`}
                  className="inline-flex items-center gap-1.5"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>{att.name}</span>
                </span>
              ))}
            </div>
          )
        )}

        {message.content.trim() && (
          <div className="max-w-[82%] rounded-2xl bg-[#F2F2F0] dark:bg-[#232328] px-4 py-2.5 text-[15.5px] leading-[1.6] text-[#18181B] dark:text-[#F2F2F4] whitespace-pre-wrap break-words">
            {message.content}
          </div>
        )}

        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity pr-1">
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy message"
            title="Copy message"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#7A7A82] hover:text-[#18181B] dark:hover:text-[#F2F2F4] hover:bg-[#F2F2F0] dark:hover:bg-[#242429] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftEdit(message.content);
              setIsEditing(true);
            }}
            aria-label="Edit message"
            title="Edit and resend"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#7A7A82] hover:text-[#18181B] dark:hover:text-[#F2F2F4] hover:bg-[#F2F2F0] dark:hover:bg-[#242429] cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // Assistant turn
  const hasThought = Boolean(message.thought && message.thought.trim().length > 0);
  const hasSources = Boolean(message.sources && message.sources.length > 0);

  return (
    <div className="flex gap-3.5 items-start">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E6E6E2] dark:border-[#2C2C32] bg-[#FAF9F7] dark:bg-[#1C1C20] text-[#0F766E] dark:text-[#2DD4BF]">
        <LoomMark className="h-3.5 w-3.5" />
      </div>

      <div className="flex-1 min-w-0 pt-0.5">
        {hasThought && (
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setShowThought((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#63636B] dark:text-[#9C9CA6] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
            >
              {showThought ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>{message.isStreaming && !message.content ? 'Thinking…' : 'Thought process'}</span>
            </button>
            {showThought && (
              <div className="mt-2 rounded-xl border border-[#ECECE8] dark:border-[#27272D] bg-[#FAFAFA] dark:bg-[#19191D] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#63636B] dark:text-[#A1A1AA] whitespace-pre-wrap break-words">
                {message.thought}
              </div>
            )}
          </div>
        )}

        {message.isStreaming && !message.content && !hasThought && (
          <div className="flex items-center gap-2 py-1 text-sm text-[#7A7A82] dark:text-[#8A8A93]">
            <span className="loom-cursor !ml-0" aria-hidden="true" />
            <span>Working on a response…</span>
          </div>
        )}

        {message.content && (
          <MarkdownRenderer content={message.content} isStreaming={message.isStreaming} />
        )}

        {message.error && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#FECACA] dark:border-[#5C262B] bg-[#FEF2F2] dark:bg-[#29181A] px-3.5 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="leading-snug">{message.error}</p>
              <button
                type="button"
                onClick={onRegenerate}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-2 hover:opacity-80 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Try again
              </button>
            </div>
          </div>
        )}

        {hasSources && message.sources && (
          <div className="mt-4 pt-3 border-t border-[#ECECE8] dark:border-[#25252A]">
            <div className="text-[11.5px] font-medium text-[#7A7A82] dark:text-[#8A8A93] mb-1.5">
              Sources
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
              {message.sources.map((src, idx) => (
                <React.Fragment key={src.url}>
                  {idx > 0 && (
                    <span className="text-[#C8C8C4] dark:text-[#3A3A42]" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] hover:underline underline-offset-2 max-w-[260px] truncate"
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                  </a>
                </React.Fragment>
              ))}
            </div>
          </div>
        )}

        {!message.isStreaming && message.content && !message.error && (
          <div className="mt-2.5 flex items-center gap-1 text-[#7A7A82] dark:text-[#8A8A93]">
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="Copy response"
              title="Copy"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs hover:bg-[#F2F2F0] dark:hover:bg-[#232328] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span className="text-[#0F766E] dark:text-[#2DD4BF]">Copied</span>
                </>
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>

            {typeof window !== 'undefined' && 'speechSynthesis' in window && (
              <button
                type="button"
                onClick={handleSpeak}
                aria-label={isSpeaking ? 'Stop reading aloud' : 'Read aloud'}
                title={isSpeaking ? 'Stop reading' : 'Read aloud'}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs hover:bg-[#F2F2F0] dark:hover:bg-[#232328] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
              >
                {isSpeaking ? <Square className="h-3 w-3 fill-current" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            )}

            {isLastAssistant && (
              <button
                type="button"
                onClick={onRegenerate}
                aria-label="Regenerate response"
                title="Regenerate"
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs hover:bg-[#F2F2F0] dark:hover:bg-[#232328] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {!message.isStreaming &&
          message.content &&
          !message.error &&
          isLastAssistant &&
          showDoubtFollowUps &&
          onQuickFollowUp && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {DOUBT_FOLLOW_UPS.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => onQuickFollowUp(action.prompt)}
                  className="rounded-lg border border-[#E6E6E2] dark:border-[#2C2C33] bg-[#FAFAFA] dark:bg-[#1B1B1F] px-2.5 py-1.5 text-xs font-medium text-[#48484F] dark:text-[#C8C8D0] hover:border-[#0F766E]/50 dark:hover:border-[#2DD4BF]/50 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
      </div>
    </div>
  );
});

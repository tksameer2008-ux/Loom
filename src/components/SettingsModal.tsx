import React, { useEffect, useState } from 'react';
import { Monitor, Moon, Sun, X } from 'lucide-react';
import {
  MODEL_PRESETS,
  findPreset,
  type ThemeMode,
  type UserPreferences,
} from '../lib/types';
import { MAX_INSTRUCTIONS_LEN } from '../lib/validation';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  onSave: (next: UserPreferences) => void;
  isSignedIn: boolean;
}

export function SettingsModal({
  open,
  onClose,
  preferences,
  onSave,
  isSignedIn,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<UserPreferences>(preferences);

  useEffect(() => {
    if (open) {
      setDraft(preferences);
    }
  }, [open, preferences]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const currentPreset = findPreset(draft.defaultModel, draft.defaultThinking);

  const themeOptions: Array<{ value: ThemeMode; label: string; icon: React.ReactNode }> = [
    { value: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" /> },
    { value: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" /> },
    { value: 'system', label: 'System', icon: <Monitor className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="relative z-10 w-full max-w-[500px] rounded-2xl border border-[#E4E4DF] dark:border-[#2E2E35] bg-[#FFFFFF] dark:bg-[#1B1B1F] shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#ECECE8] dark:border-[#27272D] px-6 py-4">
          <h2
            id="settings-title"
            className="font-display text-base font-semibold text-[#18181B] dark:text-[#F2F2F4]"
          >
            Preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#27272E] hover:text-[#18181B] dark:hover:text-[#F2F2F4] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75dvh] overflow-y-auto loom-scroll">
          {/* Theme */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-[#18181B] dark:text-[#F2F2F4]">
              Appearance
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F4F4F2] dark:bg-[#232328] p-1">
              {themeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, theme: opt.value }))}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer ${
                    draft.theme === opt.value
                      ? 'bg-[#FFFFFF] dark:bg-[#18181B] text-[#18181B] dark:text-[#F2F2F4] shadow-sm'
                      : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F2F2F4]'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Default mode */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-[#18181B] dark:text-[#F2F2F4]">
              Default response mode
            </label>
            <div className="space-y-1.5">
              {MODEL_PRESETS.map((preset) => {
                const selected = preset.id === currentPreset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        defaultModel: preset.model,
                        defaultThinking: preset.thinkingLevel,
                      }))
                    }
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#0F766E] dark:border-[#2DD4BF] bg-[#0F766E]/5 dark:bg-[#2DD4BF]/10'
                        : 'border-[#E6E6E2] dark:border-[#2C2C33] hover:bg-[#F8F8F7] dark:hover:bg-[#222227]'
                    }`}
                  >
                    <div>
                      <div className="text-[13.5px] font-medium text-[#18181B] dark:text-[#F2F2F4]">
                        {preset.label}
                      </div>
                      <div className="text-xs text-[#63636B] dark:text-[#9C9CA6]">
                        {preset.description}
                      </div>
                    </div>
                    <span
                      className={`h-4 w-4 rounded-full border shrink-0 ${
                        selected
                          ? 'border-[5px] border-[#0F766E] dark:border-[#2DD4BF]'
                          : 'border-[#C8C8C4] dark:border-[#4A4A52]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Web search default */}
          <div className="flex items-center justify-between gap-4 py-1">
            <div>
              <div className="text-sm font-medium text-[#18181B] dark:text-[#F2F2F4]">
                Web search by default
              </div>
              <div className="text-xs text-[#63636B] dark:text-[#9C9CA6]">
                Turn on live web citations automatically in new chats.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.webSearchDefault}
              onClick={() =>
                setDraft((d) => ({ ...d, webSearchDefault: !d.webSearchDefault }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                draft.webSearchDefault
                  ? 'bg-[#0F766E] dark:bg-[#2DD4BF]'
                  : 'bg-[#D6D6D1] dark:bg-[#3A3A42]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  draft.webSearchDefault ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Custom instructions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="custom-instructions"
                className="text-sm font-medium text-[#18181B] dark:text-[#F2F2F4]"
              >
                Custom instructions
              </label>
              <span className="font-mono text-[11px] tabular-nums text-[#8A8A93]">
                {draft.customInstructions.length}/{MAX_INSTRUCTIONS_LEN}
              </span>
            </div>
            <textarea
              id="custom-instructions"
              rows={4}
              maxLength={MAX_INSTRUCTIONS_LEN}
              value={draft.customInstructions}
              onChange={(e) =>
                setDraft((d) => ({ ...d, customInstructions: e.target.value }))
              }
              placeholder="Example: Prefer concise answers, show TypeScript examples, and explain trade-offs briefly."
              className="w-full resize-none rounded-xl border border-[#DFDFDA] dark:border-[#2E2E35] bg-[#FAFAFA] dark:bg-[#151518] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[#18181B] dark:text-[#F2F2F4] placeholder:text-[#8A8A93] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
            />
            <p className="text-[11.5px] text-[#7A7A82] dark:text-[#8A8A93]">
              {isSignedIn
                ? 'Saved to your account and applied to every message.'
                : 'Stored in this browser. Sign in to sync across devices.'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#ECECE8] dark:border-[#27272D] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F2F2F0] dark:hover:bg-[#27272E] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-lg bg-[#18181B] dark:bg-[#F2F2F4] px-4 py-2 text-sm font-medium text-white dark:text-[#18181B] hover:opacity-90 transition-opacity cursor-pointer"
          >
            Save preferences
          </button>
        </div>
      </div>
    </div>
  );
}

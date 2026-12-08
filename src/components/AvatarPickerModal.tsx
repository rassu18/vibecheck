"use client";

import React, { useState } from "react";
import { X, Check, Loader2 } from "lucide-react";

export const AVATAR_EMOJIS = [
  "🦊",
  "🐼",
  "🦁",
  "🐸",
  "🦄",
  "🐯",
  "🐙",
  "🤖",
  "👽",
  "😎",
  "🤠",
  "🧙‍♂️",
] as const;

export const AVATAR_COLORS = [
  { name: "Emerald", hex: "#10B981", ringClass: "ring-emerald-500 bg-emerald-100" },
  { name: "Violet", hex: "#7C3AED", ringClass: "ring-violet-500 bg-violet-100" },
  { name: "Amber", hex: "#F59E0B", ringClass: "ring-amber-500 bg-amber-100" },
  { name: "Rose", hex: "#F43F5E", ringClass: "ring-rose-500 bg-rose-100" },
  { name: "Sky", hex: "#0EA5E9", ringClass: "ring-sky-500 bg-sky-100" },
  { name: "Indigo", hex: "#6366F1", ringClass: "ring-indigo-500 bg-indigo-100" },
] as const;

export interface AvatarPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialEmoji?: string;
  initialColor?: string;
  onSave: (avatarEmoji: string, avatarColor: string) => Promise<void>;
}

export function AvatarPickerModal({
  isOpen,
  onClose,
  initialEmoji = "🦊",
  initialColor = "#10B981",
  onSave,
}: AvatarPickerModalProps) {
  const [selectedEmoji, setSelectedEmoji] = useState(initialEmoji);
  const [selectedColor, setSelectedColor] = useState(initialColor);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(selectedEmoji, selectedColor);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose your avatar"
      data-testid="avatar-picker-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Pick Your Avatar</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close avatar picker"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Preview */}
        <div className="flex justify-center">
          <div
            data-testid="avatar-picker-preview"
            className="w-16 h-16 rounded-full flex items-center justify-center text-3xl shadow-sm border-4"
            style={{
              backgroundColor: `${selectedColor}20`,
              borderColor: selectedColor,
            }}
          >
            {selectedEmoji}
          </div>
        </div>

        {/* 12 Emoji Options */}
        <div>
          <span className="text-xs font-semibold text-slate-600 block mb-2">
            Character
          </span>
          <div className="grid grid-cols-6 gap-2">
            {AVATAR_EMOJIS.map((emoji) => {
              const isSelected = selectedEmoji === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setSelectedEmoji(emoji)}
                  data-testid={`avatar-emoji-${emoji}`}
                  className={`h-10 rounded-xl text-xl flex items-center justify-center border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-violet-50 border-violet-500 ring-2 ring-violet-400 scale-105"
                      : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        </div>

        {/* 6 Vibrant Ring Colors */}
        <div>
          <span className="text-xs font-semibold text-slate-600 block mb-2">
            Ring Color
          </span>
          <div className="flex items-center justify-between gap-2">
            {AVATAR_COLORS.map((c) => {
              const isSelected = selectedColor === c.hex;
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setSelectedColor(c.hex)}
                  data-testid={`avatar-color-${c.name.toLowerCase()}`}
                  aria-label={c.name}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                    isSelected ? "scale-110 ring-2 ring-offset-2 ring-slate-900" : ""
                  }`}
                  style={{ backgroundColor: c.hex }}
                >
                  {isSelected && <Check className="w-4 h-4 text-white stroke-[3]" />}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={() => void handleSave()}
          data-testid="save-avatar-button"
          className="w-full py-3 px-4 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-emerald-600 to-violet-600 hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          <span>{isSaving ? "Saving..." : "Save Avatar"}</span>
        </button>
      </div>
    </div>
  );
}

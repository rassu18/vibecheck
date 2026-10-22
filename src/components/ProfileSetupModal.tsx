"use client";

import React, { useState, useEffect, useRef } from "react";
import { Sparkles, X, Check, AlertCircle, Loader2 } from "lucide-react";
import {
  AVATAR_PRESETS,
  type AvatarPreset,
  validateDisplayName,
  validateAvatarKey,
} from "@/lib/validation/group";
import type { Profile } from "@/lib/hooks/useProfile";

export interface AvatarMeta {
  key: AvatarPreset;
  label: string;
  gradient: string;
  accentColor: string;
  glyph: string;
}

export const AVATAR_METAS: Record<AvatarPreset, AvatarMeta> = {
  avatar_1: {
    key: "avatar_1",
    label: "Electric Violet",
    gradient: "from-[#6366F1] to-[#4F46E5]",
    accentColor: "#6366F1",
    glyph: "★",
  },
  avatar_2: {
    key: "avatar_2",
    label: "Sunset Coral",
    gradient: "from-[#FF5376] to-[#E11D48]",
    accentColor: "#FF5376",
    glyph: "✦",
  },
  avatar_3: {
    key: "avatar_3",
    label: "Emerald Spark",
    gradient: "from-[#10B981] to-[#059669]",
    accentColor: "#10B981",
    glyph: "▲",
  },
  avatar_4: {
    key: "avatar_4",
    label: "Amber Flare",
    gradient: "from-[#F59E0B] to-[#D97706]",
    accentColor: "#F59E0B",
    glyph: "◆",
  },
  avatar_5: {
    key: "avatar_5",
    label: "Cyan Wave",
    gradient: "from-[#06B6D4] to-[#0284C7]",
    accentColor: "#06B6D4",
    glyph: "●",
  },
  avatar_6: {
    key: "avatar_6",
    label: "Neon Purple",
    gradient: "from-[#A855F7] to-[#7C3AED]",
    accentColor: "#A855F7",
    glyph: "■",
  },
};

export interface ProfileSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (profile: Profile) => void;
  initializeGuest: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateProfile?: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  initialDisplayName?: string;
  initialAvatarKey?: AvatarPreset;
  isEditing?: boolean;
}

function ProfileSetupDialog({
  onClose,
  onSuccess,
  initializeGuest,
  updateProfile,
  initialDisplayName = "",
  initialAvatarKey = "avatar_1",
  isEditing = false,
}: Omit<ProfileSetupModalProps, "isOpen">) {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarPreset>(initialAvatarKey);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerElementRef = useRef<HTMLElement | null>(null);

  // Focus input on mount & remember triggering element for restoration
  useEffect(() => {
    triggerElementRef.current = (document.activeElement as HTMLElement) || null;
    inputRef.current?.focus();

    return () => {
      triggerElementRef.current?.focus();
    };
  }, []);

  // Handle ESC key to dismiss & Tab focus trapping
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDisplayName(val);
    if (validationError) {
      setValidationError(null);
    }
    if (submissionError) {
      setSubmissionError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmitting) return;

    // Validate display name
    const nameResult = validateDisplayName(displayName);
    if (!nameResult.isValid || !nameResult.value) {
      setValidationError(nameResult.error || "Please enter a valid display name (2–30 characters).");
      inputRef.current?.focus();
      return;
    }

    // Validate avatar key
    const avatarResult = validateAvatarKey(selectedAvatar);
    if (!avatarResult.isValid || !avatarResult.value) {
      setValidationError(avatarResult.error || "Please select a supported avatar.");
      return;
    }

    setValidationError(null);
    setSubmissionError(null);
    setIsSubmitting(true);

    try {
      const result = isEditing && updateProfile
        ? await updateProfile(nameResult.value, avatarResult.value)
        : await initializeGuest(nameResult.value, avatarResult.value);

      if (result) {
        onSuccess?.(result);
        onClose();
      } else {
        setSubmissionError("Failed to set up profile. Please check your connection and try again.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred. Please try again.";
      setSubmissionError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="relative w-full max-w-md rounded-2xl bg-[#141726] border border-[#272D45] p-5 sm:p-6 shadow-2xl text-left overflow-hidden arcade-glow animate-in zoom-in-95 duration-200 min-w-0"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#23283E] pb-3.5 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FF5376]/10 border border-[#FF5376]/30 flex items-center justify-center text-[#FF5376] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="profile-modal-title"
                className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug"
              >
                {isEditing ? "Edit Your Profile" : "Set Up Your Player Profile"}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {isEditing
                  ? "Update how your friends see you in games."
                  : "Pick a nickname and avatar to join your friends."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1E2337] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] shrink-0 cursor-pointer disabled:opacity-50"
            aria-label="Close profile setup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Submission Error Alert */}
        {submissionError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-950/40 border border-rose-800/50 text-rose-200 text-xs flex items-start gap-2.5 animate-in fade-in duration-150"
          >
            <AlertCircle className="w-4 h-4 text-[#FF5376] shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-rose-100">Setup failed</p>
              <p className="mt-0.5 leading-relaxed text-rose-300">{submissionError}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Display Name Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="display-name-input"
                className="text-xs font-semibold text-zinc-200 block"
              >
                Your Nickname
              </label>
              <span className="text-[11px] text-zinc-500 font-mono">
                {displayName.length}/30
              </span>
            </div>
            <input
              ref={inputRef}
              id="display-name-input"
              type="text"
              value={displayName}
              onChange={handleNameChange}
              disabled={isSubmitting}
              maxLength={30}
              placeholder="e.g. Maya, Leo, PizzaLover"
              autoComplete="nickname"
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#0D0F17] border ${
                validationError ? "border-rose-500" : "border-[#2B3252]"
              } text-white placeholder-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5376] focus:border-transparent transition-all disabled:opacity-50`}
            />
            {validationError && (
              <p className="mt-1.5 text-xs text-rose-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{validationError}</span>
              </p>
            )}
          </div>

          {/* Avatar Preset Selection */}
          <div>
            <label className="text-xs font-semibold text-zinc-200 block mb-2">
              Choose an Avatar
            </label>
            <div
              role="radiogroup"
              aria-label="Avatar presets"
              className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-2.5"
            >
              {AVATAR_PRESETS.map((key) => {
                const meta = AVATAR_METAS[key];
                const isSelected = selectedAvatar === key;

                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`Select avatar ${key.replace("_", " ")} (${meta.label})`}
                    disabled={isSubmitting}
                    onClick={() => {
                      setSelectedAvatar(key);
                      if (submissionError) setSubmissionError(null);
                    }}
                    className={`group relative flex flex-col items-center justify-center p-2 rounded-xl border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? "bg-[#1C2136] border-[#FF5376] shadow-md shadow-rose-950/40 scale-105"
                        : "bg-[#131625] border-[#272D45] hover:border-zinc-500 hover:bg-[#181C2E]"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full bg-gradient-to-tr ${meta.gradient} flex items-center justify-center text-sm font-bold text-white shadow-inner`}
                    >
                      <span>{meta.glyph}</span>
                    </div>

                    <span className="text-[10px] text-zinc-400 mt-1 font-medium truncate max-w-full">
                      {key.replace("avatar_", "#")}
                    </span>

                    {isSelected && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF5376] text-white flex items-center justify-center text-[10px] shadow">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Form Actions */}
          <div className="pt-2 flex flex-col gap-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#6366F1] to-[#FF5376] hover:from-[#4F46E5] hover:to-[#E84063] transition-all duration-200 shadow-md shadow-indigo-950/50 hover:shadow-indigo-800/40 hover:scale-[1.01] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{isEditing ? "Updating Profile..." : "Creating Profile..."}</span>
                </>
              ) : (
                <span>{isEditing ? "Save Changes" : "Continue to Game"}</span>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full py-2 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ProfileSetupModal(props: ProfileSetupModalProps) {
  if (!props.isOpen) return null;

  return (
    <ProfileSetupDialog
      key={`${props.initialDisplayName || ""}-${props.initialAvatarKey || "avatar_1"}-${props.isEditing ? "edit" : "new"}`}
      {...props}
    />
  );
}

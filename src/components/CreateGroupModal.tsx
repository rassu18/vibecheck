"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Sparkles, X, Check, Copy, AlertCircle, Loader2, Users, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { validateGroupName } from "@/lib/validation/group";
import type { CreateGroupSecureResult } from "@/lib/supabase/types";

export interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (group: CreateGroupSecureResult) => void;
}

function CreateGroupDialog({
  onClose,
  onSuccess,
}: Omit<CreateGroupModalProps, "isOpen">) {
  const [supabase] = useState(() => createClient());
  const [groupName, setGroupName] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [rpcError, setRpcError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [createdGroup, setCreatedGroup] = useState<CreateGroupSecureResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerElementRef = useRef<HTMLElement | null>(null);
  const isCreatingRef = useRef(false);

  // Focus input on mount & preserve triggering element for restoration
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
      if (e.key === "Escape" && !isCreating) {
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
  }, [isCreating, onClose]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setGroupName(e.target.value);
    if (validationError) {
      setValidationError(null);
    }
    if (rpcError) {
      setRpcError(null);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();

    // Concurrency guard against duplicate submissions
    if (isCreating || isCreatingRef.current) return;

    // Validate group name using existing validator
    const nameResult = validateGroupName(groupName);
    if (!nameResult.isValid || !nameResult.value) {
      setValidationError(nameResult.error || "Group name must be between 2 and 50 characters.");
      inputRef.current?.focus();
      return;
    }

    setValidationError(null);
    setRpcError(null);
    setIsCreating(true);
    isCreatingRef.current = true;

    try {
      // Call create_group_secure RPC via browser client
      const { data, error } = await supabase.rpc("create_group_secure", {
        p_name: nameResult.value,
      });

      if (error) {
        setRpcError(error.message || "Failed to create group. Please try again.");
        return;
      }

      // Authorize response before displaying invite details
      if (data && data.role === "creator" && typeof data.invite_token === "string") {
        setCreatedGroup(data);
        onSuccess?.(data);
      } else {
        setRpcError("Unexpected response received from server.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      setRpcError(msg);
    } finally {
      setIsCreating(false);
      isCreatingRef.current = false;
    }
  };

  const handleCopyToken = async () => {
    if (!createdGroup?.invite_token) return;

    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      setCopied(false);
      setCopyError("Clipboard copying is not supported in this browser. Please copy manually.");
      return;
    }

    try {
      await navigator.clipboard.writeText(createdGroup.invite_token);
      setCopied(true);
      setCopyError(null);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
      setCopyError("Failed to copy invite token to clipboard. Please copy manually.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-group-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isCreating) {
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
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#6366F1] to-[#FF5376] flex items-center justify-center text-white shadow-md shadow-indigo-900/30 shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="create-group-title"
                className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug"
              >
                {createdGroup ? "Group Created!" : "Create a New Group"}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {createdGroup
                  ? "Share your group invite token with your circle."
                  : "Give your room a name to kick off game sessions."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isCreating}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1E2337] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] shrink-0 cursor-pointer disabled:opacity-50"
            aria-label="Close group creation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* RPC Error Alert */}
        {rpcError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-950/40 border border-rose-800/50 text-rose-200 text-xs flex items-start gap-2.5 animate-in fade-in duration-150"
          >
            <AlertCircle className="w-4 h-4 text-[#FF5376] shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-rose-100">Creation failed</p>
              <p className="mt-0.5 leading-relaxed text-rose-300">{rpcError}</p>
            </div>
          </div>
        )}

        {/* Form View (Before Creation) */}
        {!createdGroup ? (
          <form onSubmit={handleCreateGroup} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="group-name-input"
                  className="text-xs font-semibold text-zinc-200 block"
                >
                  Group Name
                </label>
                <span className="text-[11px] text-zinc-500 font-mono">
                  {groupName.length}/50
                </span>
              </div>
              <input
                ref={inputRef}
                id="group-name-input"
                type="text"
                value={groupName}
                onChange={handleNameChange}
                disabled={isCreating}
                maxLength={50}
                placeholder="e.g. Friday Game Night, The Chaos Club"
                autoComplete="off"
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

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="submit"
                disabled={isCreating}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#6366F1] to-[#FF5376] hover:from-[#4F46E5] hover:to-[#E84063] transition-all duration-200 shadow-md shadow-indigo-950/50 hover:shadow-indigo-800/40 hover:scale-[1.01] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Creating Group...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Create Group</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                disabled={isCreating}
                className="w-full py-2 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 rounded-lg cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          /* Success View (After Creation) */
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Created Group Details */}
            <div className="p-4 rounded-xl bg-[#0D0F17] border border-[#23283E]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-zinc-400">Group Name</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                  Creator
                </span>
              </div>
              <p
                data-testid="created-group-name"
                className="text-base sm:text-lg font-bold text-white tracking-tight"
              >
                {createdGroup.name}
              </p>
            </div>

            {/* Invite Token Card - Only shown if authorized token returned */}
            {createdGroup.invite_token && (
              <div className="p-4 rounded-xl bg-[#131625] border border-[#272D45]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-zinc-300">Invite Token</span>
                  <span className="text-[10px] text-zinc-500 font-mono">12-char secure</span>
                </div>

                <div className="flex items-center gap-2">
                  <div
                    data-testid="invite-token-display"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#0D0F17] border border-[#2B3252] font-mono text-sm sm:text-base text-zinc-100 tracking-wider select-all"
                  >
                    {createdGroup.invite_token}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyToken}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg font-semibold text-xs transition-all duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] ${
                      copied
                        ? "bg-[#10B981] text-white shadow-md shadow-emerald-950/40"
                        : "bg-[#1E2337] text-zinc-200 hover:text-white hover:bg-[#252C45] border border-[#2B3252]"
                    }`}
                    aria-label="Copy invite token"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                {copyError && (
                  <p
                    role="alert"
                    className="mt-2 text-xs text-rose-400 flex items-center gap-1"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{copyError}</span>
                  </p>
                )}

                <p className="mt-2.5 text-[11px] text-zinc-400 leading-relaxed">
                  Invite joining will be implemented in a subsequent update. Share this token
                  with your friends to prepare for room lobbies!
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <Link
                href={`/room/${createdGroup.group_id}`}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#6366F1] to-[#FF5376] hover:from-[#4F46E5] hover:to-[#E84063] transition-all duration-200 shadow-md shadow-indigo-950/50 hover:shadow-indigo-800/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] flex items-center justify-center gap-2"
              >
                <span>Enter Room Lobby</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer rounded-lg"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function CreateGroupModal(props: CreateGroupModalProps) {
  if (!props.isOpen) return null;

  return <CreateGroupDialog {...props} />;
}

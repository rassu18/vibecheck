"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Sparkles, X, AlertCircle, Loader2, Users, ArrowRight } from "lucide-react";
import { createSquad } from "@/lib/firebase/service";
import { useProfile } from "@/lib/hooks/useProfile";
import { validateGroupName } from "@/lib/validation/group";
import type { CreateGroupSecureResult } from "@/lib/firebase/types";
import {
  detectUserRegion,
  REGION_OPTIONS,
  type SquadRegion,
} from "@/lib/region";
import { InviteSquadCard } from "@/components/vibecheck/InviteSquadCard";

export interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (group: CreateGroupSecureResult) => void;
}

function CreateGroupDialog({
  onClose,
  onSuccess,
}: Omit<CreateGroupModalProps, "isOpen">) {
  const { user } = useProfile();
  const [groupName, setGroupName] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<SquadRegion>(() =>
    detectUserRegion()
  );
  const [selectedTotalRounds, setSelectedTotalRounds] = useState<1 | 3 | 0>(3);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [rpcError, setRpcError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [createdGroup, setCreatedGroup] = useState<CreateGroupSecureResult | null>(null);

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
      if (!user) {
        setRpcError("Please set up your player profile before creating a squad.");
        return;
      }

      const data = await createSquad(
        user.uid,
        nameResult.value,
        selectedRegion,
        selectedTotalRounds
      );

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-group-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isCreating) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="relative w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl text-left overflow-hidden animate-in zoom-in-95 duration-200 min-w-0"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="create-group-title"
                className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug"
              >
                {createdGroup ? "Room Created!" : "Create a Room"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {createdGroup
                  ? "Share your 5-character Room Code with your friends."
                  : "Give your room a name to kick off game sessions."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isCreating}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 shrink-0 cursor-pointer disabled:opacity-50"
            aria-label="Close group creation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* RPC Error Alert */}
        {rpcError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in duration-150"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-rose-900">Creation failed</p>
              <p className="mt-0.5 leading-relaxed text-rose-700">{rpcError}</p>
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
                  className="text-xs font-semibold text-slate-700 block"
                >
                  Room Name
                </label>
                <span className="text-[11px] text-slate-400 font-mono">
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
                className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border ${
                  validationError ? "border-rose-500" : "border-slate-200"
                } text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-all disabled:opacity-50`}
              />
              {validationError && (
                <p className="mt-1.5 text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{validationError}</span>
                </p>
              )}
            </div>

            <div>
              <span className="text-xs font-semibold text-slate-700 block mb-1.5">
                Question Pack
              </span>
              <div
                role="radiogroup"
                aria-label="Question pack region"
                className="grid grid-cols-3 gap-2"
              >
                {REGION_OPTIONS.map((opt) => {
                  const isActive = selectedRegion === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => setSelectedRegion(opt.value)}
                      disabled={isCreating}
                      data-testid={`region-pill-${opt.value}`}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        isActive
                          ? "bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:border-blue-400 hover:text-slate-900"
                      }`}
                    >
                      <span aria-hidden="true">{opt.flag}</span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-slate-700 block mb-1.5">
                Match Length
              </span>
              <div
                role="radiogroup"
                aria-label="Match length"
                className="grid grid-cols-3 gap-2"
              >
                {[
                  { value: 1 as const, label: "1 Round" },
                  { value: 3 as const, label: "3 Rounds (Rec.)" },
                  { value: 0 as const, label: "Endless" },
                ].map((opt) => {
                  const isActive = selectedTotalRounds === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => setSelectedTotalRounds(opt.value)}
                      disabled={isCreating}
                      data-testid={`match-length-pill-${opt.value}`}
                      className={`py-2 px-2 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer ${
                        isActive
                          ? "bg-violet-50 border-violet-500 text-violet-900 ring-1 ring-violet-500"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:border-violet-400 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="submit"
                disabled={isCreating}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700 transition-all duration-200 shadow-xs active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Creating Room...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Create Room</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                disabled={isCreating}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-400 rounded-lg cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          /* Success View (After Creation) */
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Created Group Details */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">Room Name</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Creator
                </span>
              </div>
              <p
                data-testid="created-group-name"
                className="text-base sm:text-lg font-bold text-slate-900 tracking-tight"
              >
                {createdGroup.name}
              </p>
            </div>

            <InviteSquadCard
              squadName={createdGroup.name}
              inviteCode={
                createdGroup.invite_code ||
                createdGroup.invite_token.slice(0, 5).toUpperCase()
              }
              inviteToken={
                createdGroup.invite_code ||
                createdGroup.invite_token.slice(0, 5).toUpperCase()
              }
            />

            <div className="flex flex-col gap-2 pt-1">
              <Link
                href={`/room?id=${encodeURIComponent(createdGroup.group_id || (createdGroup as unknown as { id?: string }).id || "")}`}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700 transition-all duration-200 shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 flex items-center justify-center gap-2"
              >
                <span>Enter Room Lobby</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer rounded-lg"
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

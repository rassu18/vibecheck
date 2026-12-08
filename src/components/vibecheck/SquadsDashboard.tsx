"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { Plus, Copy, Check, Loader2, ArrowUpRight } from "lucide-react";
import type { SquadSummaryItem } from "@/lib/hooks/useSquadsList";

export interface SquadsDashboardProps {
  squads: SquadSummaryItem[];
  isLoading: boolean;
  onCreateSquadClick: () => void;
}

export function buildWhatsAppShareUrl(
  squadName: string,
  inviteCode: string,
  _inviteToken?: string
): string {
  const text = `Join my VibeCheck party room "${squadName}"! Open VibeCheck and enter Room Code: ${inviteCode}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

const STACK_AVATARS = ["🦊", "🐻", "🐨", "🐼"];

export function SquadsDashboard({
  squads,
  isLoading,
  onCreateSquadClick,
}: SquadsDashboardProps) {
  const [joinCode, setJoinCode] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showJoinInput, setShowJoinInput] = useState(false);
  const joinLinkRef = useRef<HTMLAnchorElement>(null);

  const handleJoinViaCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    joinLinkRef.current?.click();
  };

  const handleCopyCode = async (squad: SquadSummaryItem) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(squad.invite_code);
      setCopiedId(squad.id);
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  return (
    <div data-testid="squads-dashboard" className="w-full space-y-4">
      {/* Primary & Secondary Actions */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={onCreateSquadClick}
          data-testid="create-squad-button"
          className="flex-1 flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4 stroke-[2.25]" />
          <span>Start a Game</span>
        </button>

        {!showJoinInput ? (
          <button
            type="button"
            onClick={() => setShowJoinInput(true)}
            data-testid="toggle-join-code-button"
            className="sm:w-auto py-3.5 px-5 rounded-2xl text-sm font-semibold text-blue-600 bg-white border border-slate-200/80 hover:bg-blue-50 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
          >
            Join with Room Code
          </button>
        ) : null}
      </div>

      {/* Clean Join via Code Form */}
      <form onSubmit={handleJoinViaCode} className="flex items-center gap-2">
        <input
          type="text"
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          placeholder="Enter 5-character Room Code (e.g. K7M9P)"
          maxLength={64}
          aria-label="Join with Room Code"
          data-testid="join-via-code-input"
          className="flex-1 min-w-0 px-4 py-3 rounded-2xl bg-white border border-slate-200 text-sm font-mono font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 shadow-xs"
        />
        <Link
          ref={joinLinkRef}
          href={
            joinCode.trim()
              ? `/join?token=${encodeURIComponent(joinCode.trim())}`
              : "/join"
          }
          aria-disabled={!joinCode.trim()}
          data-testid="join-via-code-submit"
          onClick={(e) => {
            if (!joinCode.trim()) e.preventDefault();
          }}
          className={`px-5 py-3 rounded-2xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shrink-0 shadow-xs ${
            !joinCode.trim() ? "opacity-40 pointer-events-none" : "cursor-pointer"
          }`}
        >
          Join
        </Link>
      </form>

      {/* Recent Rooms List */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Recent Rooms
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {squads.length}
          </span>
        </div>

        {isLoading ? (
          <div data-testid="recent-rooms-skeleton" className="space-y-3">
            <div className="flex items-center gap-2 px-1 text-xs font-medium text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
              <span>Loading your recent rooms...</span>
            </div>
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm animate-pulse space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="h-5 w-40 rounded-lg bg-slate-200/80" />
                  <div className="h-5 w-16 rounded-full bg-slate-100" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-6 w-16 rounded-full bg-slate-100" />
                  <div className="h-4 w-20 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : squads.length === 0 ? (
          <div
            data-testid="empty-squads-state"
            className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm text-center space-y-1.5"
          >
            <p className="text-sm font-semibold text-slate-900">No recent rooms</p>
            <p className="text-xs text-slate-500">
              Start a game to get a 5-character code or join a friend&apos;s room above.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {squads.map((squad) => {
              const avatarCount = Math.min(Math.max(squad.member_count, 1), 4);
              return (
                <div
                  key={squad.id}
                  data-testid={`squad-card-${squad.id}`}
                  className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-slate-300 transition-all space-y-4"
                >
                  <Link
                    href={`/room?id=${encodeURIComponent(squad.id)}`}
                    className="flex items-start justify-between gap-3 group"
                  >
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="text-base font-semibold text-slate-900 tracking-tight truncate group-hover:text-emerald-600 transition-colors">
                          {squad.name}
                        </h3>
                      </div>

                      {/* Stacked Member Avatars */}
                      <div className="flex items-center gap-2">
                        <div className="flex -space-x-2">
                          {STACK_AVATARS.slice(0, avatarCount).map((glyph, idx) => (
                            <span
                              key={idx}
                              className="w-6 h-6 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-xs shadow-2xs"
                              aria-hidden="true"
                            >
                              {glyph}
                            </span>
                          ))}
                        </div>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {squad.member_count}{" "}
                          {squad.member_count === 1 ? "player" : "players"}
                        </span>
                      </div>
                    </div>

                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      Rejoin
                    </span>
                  </Link>

                  {/* Clean Invite Code + Copy + WhatsApp Share Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(squad)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-mono font-semibold text-slate-800 tabular-nums transition-colors cursor-pointer"
                        title="Copy 5-character code"
                      >
                        <span>{squad.invite_code}</span>
                        {copiedId === squad.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>

                      <a
                        href={buildWhatsAppShareUrl(
                          squad.name,
                          squad.invite_code,
                          squad.invite_token
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`whatsapp-share-${squad.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-medium text-blue-600 transition-colors"
                      >
                        <span>WhatsApp</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    </div>

                    <Link
                      href={`/room?id=${encodeURIComponent(squad.id)}&mode=daily`}
                      data-testid={`open-squad-${squad.id}`}
                      className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition-colors px-2 py-1"
                    >
                      Open →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

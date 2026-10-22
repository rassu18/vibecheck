"use client";

import React, { useState } from "react";
import { Play, Sparkles, AlertCircle, Loader2, Users } from "lucide-react";
import type { QuestionCategory } from "@/lib/supabase/types";

export interface StartGameCardProps {
  isCreator: boolean;
  eligiblePlayerCount: number;
  isStartingRound: boolean;
  actionError: string | null;
  onStartRound: (category: QuestionCategory | 'all') => Promise<{ success: boolean; error?: string }>;
  onClearError?: () => void;
}

export const CATEGORY_OPTIONS: Array<{
  key: QuestionCategory | 'all';
  label: string;
  emoji: string;
}> = [
  { key: "all", label: "All Topics", emoji: "🎲" },
  { key: "everyday", label: "Everyday", emoji: "☕" },
  { key: "food", label: "Food", emoji: "🍕" },
  { key: "travel", label: "Travel", emoji: "✈️" },
  { key: "hobbies", label: "Hobbies", emoji: "🎨" },
  { key: "gaming", label: "Gaming", emoji: "🎮" },
  { key: "sports", label: "Sports", emoji: "⚽" },
  { key: "entertainment", label: "Entertainment", emoji: "🎬" },
];

export function StartGameCard({
  isCreator,
  eligiblePlayerCount,
  isStartingRound,
  actionError,
  onStartRound,
  onClearError,
}: StartGameCardProps) {
  const [selectedCategory, setSelectedCategory] = useState<QuestionCategory | 'all'>("all");

  if (!isCreator) {
    return null;
  }

  const hasEnoughPlayers = eligiblePlayerCount >= 2;

  const handleStart = async () => {
    if (!hasEnoughPlayers || isStartingRound) return;
    if (onClearError) onClearError();
    await onStartRound(selectedCategory);
  };

  return (
    <div
      data-testid="start-game-card"
      className="p-5 sm:p-6 rounded-2xl bg-[#141726] border border-[#272D45] shadow-2xl text-left arcade-glow space-y-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6366F1] to-[#FF5376] flex items-center justify-center text-white shadow-md shadow-indigo-950/40 shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              Host Controls
            </span>
            <span className="text-xs text-zinc-400">Most Likely To</span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Start a Game Round
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
            Choose a category or play with mixed questions. Everyone will vote secretly on dilemma cards!
          </p>
        </div>
      </div>

      {/* Category Pills */}
      <div>
        <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block mb-2">
          Select Category
        </label>
        <div
          data-testid="category-selector"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
        >
          {CATEGORY_OPTIONS.map((cat) => {
            const isSelected = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                disabled={isStartingRound}
                data-testid={`category-pill-${cat.key}`}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all text-left cursor-pointer disabled:opacity-50 ${
                  isSelected
                    ? "bg-[#1E2337] border-[#6366F1] text-white shadow-sm shadow-indigo-950/50 ring-1 ring-[#6366F1]"
                    : "bg-[#0D0F17] border-[#22283E] text-zinc-400 hover:text-white hover:bg-[#161A2B]"
                }`}
              >
                <span className="text-sm shrink-0" aria-hidden="true">
                  {cat.emoji}
                </span>
                <span className="truncate">{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Actionable Error Banner */}
      {actionError && (
        <div
          role="alert"
          data-testid="start-game-error"
          className="p-3 rounded-xl bg-rose-950/50 border border-rose-800/60 text-xs text-rose-300 flex items-start gap-2 animate-in fade-in duration-150"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-rose-200">Could not start game</p>
            <p className="mt-0.5 text-rose-300 leading-relaxed">{actionError}</p>
          </div>
        </div>
      )}

      {/* Minimum Player Warning or Start Action */}
      {!hasEnoughPlayers ? (
        <div
          data-testid="min-players-warning"
          className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300 flex items-start gap-2.5"
        >
          <Users className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            At least <strong className="font-bold text-amber-200">2 players</strong> are required to start a game. Share the invite code below so friends can join!
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleStart}
          disabled={isStartingRound}
          data-testid="start-game-button"
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#6366F1] to-[#FF5376] hover:from-[#4F46E5] hover:to-[#E84063] transition-all cursor-pointer shadow-lg shadow-indigo-950/40 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isStartingRound ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Starting Round...</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-white" />
              <span>Start Round 1</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}

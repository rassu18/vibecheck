"use client";

import React, { useState } from "react";
import { Play, Sparkles, AlertCircle, Loader2, Users } from "lucide-react";
import type { QuestionCategory } from "@/lib/firebase/types";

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
      className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-sm text-left space-y-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              Host Controls
            </span>
            <span className="text-xs text-slate-500">Most Likely To</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Start a Game Round
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
            Choose a category or play with mixed questions. Everyone will vote secretly on dilemma cards!
          </p>
        </div>
      </div>

      {/* Category Pills */}
      <div>
        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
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
                    ? "bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:border-blue-400 hover:bg-blue-50/40"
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
          className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2 animate-in fade-in duration-150"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-rose-800">Could not start game</p>
            <p className="mt-0.5 text-rose-700 leading-relaxed">{actionError}</p>
          </div>
        </div>
      )}

      {/* Minimum Player Warning or Start Action */}
      {!hasEnoughPlayers ? (
        <div
          data-testid="min-players-warning"
          className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2.5"
        >
          <Users className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            At least <strong className="font-bold text-amber-900">2 players</strong> are required to start a game. Share the invite code below so friends can join!
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleStart}
          disabled={isStartingRound}
          data-testid="start-game-button"
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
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

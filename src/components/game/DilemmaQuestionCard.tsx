"use client";

import React from "react";
import type { QuestionCategory, QuestionTone } from "@/lib/supabase/types";

export interface DilemmaQuestionCardProps {
  prompt: string;
  category: QuestionCategory;
  roundNumber: number;
  tone?: QuestionTone;
}

const CATEGORY_META: Record<QuestionCategory, { emoji: string; label: string }> = {
  everyday: { emoji: "☕", label: "Everyday" },
  food: { emoji: "🍕", label: "Food & Drinks" },
  travel: { emoji: "✈️", label: "Travel & Adventure" },
  hobbies: { emoji: "🎨", label: "Hobbies & Quirks" },
  gaming: { emoji: "🎮", label: "Gaming & Tech" },
  sports: { emoji: "⚽", label: "Sports & Fitness" },
  entertainment: { emoji: "🎬", label: "Pop Culture" },
};

export function DilemmaQuestionCard({
  prompt,
  category,
  roundNumber,
  tone,
}: DilemmaQuestionCardProps) {
  const meta = CATEGORY_META[category] || { emoji: "🎲", label: category };

  return (
    <div
      data-testid="dilemma-card"
      className="p-5 sm:p-7 rounded-2xl bg-[#141726] border border-[#272D45] shadow-2xl text-left arcade-glow relative overflow-hidden"
    >
      {/* Decorative top accent gradient bar */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#6366F1] via-[#FF5376] to-[#10B981]" />

      {/* Header Badges */}
      <div className="flex items-center justify-between gap-2 mb-3.5 flex-wrap">
        <div className="flex items-center gap-1.5">
          <span
            data-testid="round-number-badge"
            className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-gradient-to-r from-[#6366F1] to-[#FF5376] text-white shadow-sm"
          >
            Round {roundNumber}
          </span>
          <span
            data-testid="category-badge"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#1E2337] text-zinc-300 border border-[#2E3553]"
          >
            <span aria-hidden="true">{meta.emoji}</span>
            <span>{meta.label}</span>
          </span>
        </div>

        {tone && (
          <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
            {tone}
          </span>
        )}
      </div>

      {/* Main Dilemma Question Text */}
      <div className="space-y-1">
        <h3
          data-testid="dilemma-prompt"
          className="text-lg sm:text-2xl font-black text-white tracking-tight leading-snug break-words"
        >
          {prompt}
        </h3>
        <p className="text-xs text-zinc-400">
          Vote secretly for the person in this room who fits this prompt best!
        </p>
      </div>
    </div>
  );
}

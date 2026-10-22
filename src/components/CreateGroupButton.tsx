"use client";

import React, { useState } from "react";
import { Sparkles, ArrowRight, Info } from "lucide-react";

export function CreateGroupButton() {
  const [clicked, setClicked] = useState(false);

  return (
    <div className="w-full flex flex-col items-center gap-2.5 sm:gap-3 min-w-0">
      <button
        type="button"
        onClick={() => setClicked(true)}
        className="group relative w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2.5 sm:gap-3 px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl font-semibold text-base sm:text-lg text-white bg-gradient-to-r from-[#6366F1] to-[#FF5376] hover:from-[#4F46E5] hover:to-[#E84063] transition-all duration-200 shadow-lg shadow-indigo-950/40 hover:shadow-indigo-800/50 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0F17] cursor-pointer"
        aria-label="Create a group (Preview mode)"
      >
        <Sparkles className="w-5 h-5 text-white/90 group-hover:rotate-12 transition-transform duration-200 shrink-0" />
        <span>Create a Group</span>
        <ArrowRight className="w-5 h-5 text-white/80 group-hover:translate-x-1 transition-transform duration-200 shrink-0" />
      </button>

      <div className="flex items-center justify-center gap-1.5 text-xs text-zinc-400 font-medium text-center flex-wrap">
        <span className="inline-block w-2 h-2 rounded-full bg-[#10B981] animate-pulse shrink-0" />
        <span>Preview Mode • Group creation activates in Milestone 2</span>
      </div>

      {clicked && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2 w-full max-w-md p-3.5 sm:p-4 rounded-xl bg-[#161928] border border-[#272D45] text-left shadow-xl animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-[#FF5376] shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-zinc-100">Milestone 1 Foundation Verified</p>
              <p className="text-zinc-400 mt-1 text-xs leading-relaxed">
                You are viewing the verified Milestone 1 foundation. The group creation wizard, shareable invite links, and guest lobby are scheduled for Milestone 2.
              </p>
              <button
                type="button"
                onClick={() => setClicked(false)}
                className="mt-3 text-xs font-semibold text-[#FF5376] hover:text-[#ff7492] underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FF5376] rounded cursor-pointer"
              >
                Dismiss notice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

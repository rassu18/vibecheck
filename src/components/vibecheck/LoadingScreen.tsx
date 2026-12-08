"use client";

import React from "react";
import { BrandLogo } from "@/components/BrandLogo";

export interface LoadingScreenProps {
  message?: string;
  subtext?: string;
}

export function LoadingScreen({
  message = "Warming up your party room...",
  subtext = "Syncing your rooms...",
}: LoadingScreenProps) {
  return (
    <div
      data-testid="vibecheck-loading-screen"
      role="status"
      aria-live="polite"
      className="w-full max-w-md mx-auto py-10 px-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col items-center justify-center text-center space-y-4 animate-in fade-in duration-200"
    >
      <div className="relative flex items-center justify-center w-16 h-16">
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-4 border-emerald-100 border-t-emerald-600 border-r-violet-600 animate-spin"
        />
        <div className="animate-pulse">
          <BrandLogo size="lg" showWordmark={false} />
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-bold text-slate-900 tracking-tight">
          {message}
        </p>
        <p className="text-xs text-slate-500 font-medium">{subtext}</p>
      </div>
    </div>
  );
}

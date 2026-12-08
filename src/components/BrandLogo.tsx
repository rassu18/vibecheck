"use client";

import React, { useId } from "react";

export interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}

export function BrandLogo({
  size = "md",
  showWordmark = true,
}: BrandLogoProps) {
  const gradId = useId();
  const boxClass =
    size === "sm"
      ? "w-7 h-7"
      : size === "lg"
      ? "w-10 h-10"
      : "w-8 h-8";
  const textClass =
    size === "sm"
      ? "text-sm"
      : size === "lg"
      ? "text-xl sm:text-2xl"
      : "text-base sm:text-lg";

  return (
    <span data-testid="brand-logo" className="inline-flex items-center gap-2 shrink-0">
      <svg
        viewBox="0 0 64 64"
        className={`${boxClass} shrink-0 drop-shadow-xs`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="65%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <path
          d="M14 8 H50 C54.4 8 58 11.6 58 16 V40 C58 44.4 54.4 48 50 48 H28 L16 57 C14.6 58 12.5 57 12.5 55.2 V48 H14 C9.6 48 6 44.4 6 40 V16 C6 11.6 9.6 8 14 8 Z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M21 29 L29 37 L45 19"
          fill="none"
          stroke="#FDE68A"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="46" cy="18" r="2.6" fill="#FFFFFF" />
      </svg>

      {showWordmark && (
        <span className={`font-extrabold ${textClass} tracking-tight text-slate-900`}>
          <span>Vibe</span>
          <span className="bg-gradient-to-r from-emerald-600 via-violet-600 to-amber-500 bg-clip-text text-transparent">
            Check
          </span>
        </span>
      )}
    </span>
  );
}

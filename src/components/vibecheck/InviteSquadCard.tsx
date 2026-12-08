"use client";

import React, { useState } from "react";
import { Check, Copy, MessageCircle, Share2, MessageSquare } from "lucide-react";
import { shareSquadInvite } from "@/lib/capacitor/native";

export interface InviteSquadCardProps {
  squadName: string;
  inviteCode: string;
  inviteToken?: string;
}

export function buildInviteMessage(
  squadName: string,
  inviteCode: string
): string {
  return `Join my VibeCheck party room "${squadName}"! Open VibeCheck and enter Room Code: ${inviteCode}`;
}

export function buildWhatsAppInviteUrl(
  squadName: string,
  inviteCode: string
): string {
  const msg = buildInviteMessage(squadName, inviteCode);
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function buildSmsInviteUrl(
  squadName: string,
  inviteCode: string
): string {
  const msg = buildInviteMessage(squadName, inviteCode);
  return `sms:?body=${encodeURIComponent(msg)}`;
}

export function InviteSquadCard({
  squadName,
  inviteCode,
  inviteToken,
}: InviteSquadCardProps) {
  const [copied, setCopied] = useState(false);

  const displayCode = (inviteCode || inviteToken || "").toUpperCase();
  const whatsappUrl = buildWhatsAppInviteUrl(squadName, displayCode);
  const smsUrl = buildSmsInviteUrl(squadName, displayCode);

  const handleCopyCode = async () => {
    if (!displayCode) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(displayCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleNativeShare = async () => {
    await shareSquadInvite({
      squadName,
      inviteCode: displayCode,
    });
  };

  return (
    <div
      data-testid="invite-squad-card"
      className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4 text-left"
    >
      <div>
        <h3 className="text-sm font-bold text-slate-900">Invite Friends</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Share this 5-character Room Code or tap below to invite friends on WhatsApp or Messages.
        </p>
      </div>

      {/* 5-char Uppercase Room Code + Copy Code Button */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
        <span
          data-testid="invite-squad-code"
          className="text-2xl sm:text-3xl font-mono font-black tracking-[0.2em] text-slate-900 select-all"
        >
          {displayCode}
        </span>

        <button
          type="button"
          onClick={handleCopyCode}
          data-testid="invite-copy-code-button"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800 transition-colors cursor-pointer shrink-0 shadow-2xs"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-emerald-700">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              <span>Copy Code</span>
            </>
          )}
        </button>
      </div>

      {/* Share Buttons: WhatsApp (Emerald), SMS (Ocean Blue), More (@capacitor/share) */}
      <div className="flex flex-col sm:flex-row gap-2">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="invite-whatsapp-link"
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>Share via WhatsApp</span>
        </a>

        <a
          href={smsUrl}
          data-testid="invite-sms-link"
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shadow-xs"
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>Share via SMS</span>
        </a>

        <button
          type="button"
          onClick={handleNativeShare}
          data-testid="invite-more-share-button"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>More</span>
        </button>
      </div>
    </div>
  );
}

import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 text-slate-900 overflow-x-hidden">
      <header className="w-full border-b border-slate-200 bg-white/95 backdrop-blur-sm sticky top-0 z-50 pt-safe">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo size="md" />
          </Link>
          <Link
            href="/"
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            ← Back to Home
          </Link>
        </div>
      </header>

      <main className="flex-1 px-3.5 sm:px-6 py-6 sm:py-10 max-w-3xl mx-auto w-full">
        <article className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-5 text-sm text-slate-600 leading-relaxed">
          <div>
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold text-white bg-gradient-to-r from-emerald-600 to-violet-600 mb-3">
              VibeCheck: Party Polls
            </span>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Privacy Policy
            </h1>
            <p className="text-xs text-slate-500 mt-1.5">
              <strong>App &amp; Package:</strong> VibeCheck: Party Polls (
              <code>com.vibecheck.squadpolls</code>) •{" "}
              <strong>Effective Date:</strong> December 8, 2026
            </p>
          </div>

          <p>
            VibeCheck: Party Polls is built for lighthearted, low-friction party games with
            friends. We collect only the minimum gameplay data needed to run live rooms and
            leaderboards.
          </p>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900">1. Data We Collect</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Anonymous Account Identifier:</strong> An anonymous Firebase
                Authentication user ID (<code>uid</code>) generated automatically when you
                join or create a room.
              </li>
              <li>
                <strong>Display Profile:</strong> Your chosen nickname, avatar preset/emoji,
                and avatar ring color.
              </li>
              <li>
                <strong>Gameplay &amp; Room Data:</strong> Temporary 5-character room codes,
                poll votes, round/match scores, in-game virtual coins, and lifetime profile
                points.
              </li>
              <li>
                <strong>Coarse Region Preference:</strong> Your selected question-pack region
                (<code>IN</code>, <code>US</code>, or <code>GLOBAL</code>), detected locally
                from device timezone/locale without GPS.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900">2. Data We Do NOT Collect</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>No email address, phone number, or password.</li>
              <li>No device contacts, SMS messages, camera, or microphone access.</li>
              <li>No precise GPS or background location tracking.</li>
              <li>No third-party advertising IDs or cross-app behavioral tracking.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900">
              3. Security, Storage &amp; Retention
            </h2>
            <p>
              All game traffic is encrypted in transit via HTTPS/TLS and stored using Google
              Firebase (Cloud Firestore in <code>asia-south1</code>) with strict per-user
              and per-room security rules. Individual poll votes are restricted so players
              cannot scrape or list other players&apos; secret votes.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900">4. Deleting Your Data</h2>
            <p>
              You can clear your anonymous session at any time by clearing the app&apos;s
              storage in Android Settings (Apps → VibeCheck → Storage → Clear Storage) or
              uninstalling the app. To request deletion of server-side anonymous session
              data, email{" "}
              <a
                href="mailto:support@vibecheckpolls.app"
                className="text-emerald-700 font-semibold underline"
              >
                support@vibecheckpolls.app
              </a>{" "}
              with your display name and approximate room date.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}

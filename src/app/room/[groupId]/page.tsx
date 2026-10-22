import React, { Suspense, use } from "react";
import Link from "next/link";
import { RoomLobbyView } from "@/components/RoomLobbyView";

function RoomLobbyContainer({
  paramsPromise,
}: {
  paramsPromise: Promise<{ groupId: string }>;
}) {
  const { groupId } = use(paramsPromise);
  return <RoomLobbyView groupId={groupId} />;
}

export default function RoomPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#0D0F17] text-[#F3F4F8] overflow-x-hidden">
      {/* Top Header */}
      <header className="w-full border-b border-[#1E2337] bg-[#0D0F17]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 shrink-0 group">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#6366F1] to-[#FF5376] flex items-center justify-center shadow-md shadow-indigo-900/30 shrink-0 group-hover:scale-105 transition-transform">
              <span className="font-black text-white text-base tracking-tighter">FL</span>
            </div>
            <span className="font-extrabold text-base sm:text-lg md:text-xl tracking-tight text-white">
              Friend<span className="text-[#FF5376]">Loop</span>
            </span>
          </Link>

          <Link
            href="/"
            className="text-xs font-semibold text-zinc-400 hover:text-white px-3 py-1.5 rounded-lg hover:bg-[#1E2337] transition-colors"
          >
            ← Back to Home
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-center px-3.5 sm:px-6 py-6 sm:py-12 max-w-5xl mx-auto w-full min-w-0">
        <Suspense
          fallback={
            <div className="text-zinc-500 text-xs py-8 animate-pulse text-center">
              Loading room lobby...
            </div>
          }
        >
          <RoomLobbyContainer paramsPromise={params} />
        </Suspense>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-[#1E2337] bg-[#0A0C13] py-5 px-3.5 sm:px-4">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-400">
          <p>© 2026 FriendLoop. Built with Next.js App Router & Tailwind CSS.</p>
        </div>
      </footer>
    </div>
  );
}

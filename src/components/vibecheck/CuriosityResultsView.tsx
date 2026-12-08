"use client";

import React, { useEffect, useMemo } from "react";
import { ArrowRight, Crown, Loader2, RotateCw, Share2, Sparkles } from "lucide-react";
import type {
  DailyDropRound,
  GetOrCreateDailyDropResult,
  RevealMyVoterResult,
} from "@/lib/firebase/types";
import { AVATAR_METAS } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";
import { shareRoundResults, triggerSuccessHaptic } from "@/lib/capacitor/native";

export interface CuriosityResultsViewProps {
  drop: GetOrCreateDailyDropResult;
  isRevealing: boolean;
  actionError: string | null;
  lastRevealedVoter: RevealMyVoterResult["voter"] | null;
  onRevealVoter: (
    roundId: string
  ) => Promise<{ success: boolean; error?: string }>;
  onPlayNextRound?: (
    resetMatch?: boolean
  ) => Promise<{ success: boolean; error?: string }>;
  isStartingNextRound?: boolean;
}

export interface RoundSuperlatives {
  mostPicked: {
    userId: string;
    displayName: string;
    avatarKey: string;
    totalVotes: number;
  } | null;
  unanimousLegend: {
    displayName: string;
    prompt: string;
  } | null;
  plotTwist: {
    tiedNames: string[];
    prompt: string;
  } | null;
}

/**
 * Computes deterministic party superlative awards from a completed round's vote tallies.
 */
export function computeRoundSuperlatives(rounds: DailyDropRound[]): RoundSuperlatives {
  const voteTotals = new Map<
    string,
    { userId: string; displayName: string; avatarKey: string; totalVotes: number }
  >();

  let unanimousLegend: RoundSuperlatives["unanimousLegend"] = null;
  let plotTwist: RoundSuperlatives["plotTwist"] = null;

  for (const round of rounds) {
    const results = round.results || [];
    const positiveResults = results.filter((r) => r.vote_count > 0);
    const totalRoundVotes = positiveResults.reduce((sum, r) => sum + r.vote_count, 0);

    for (const item of positiveResults) {
      const existing = voteTotals.get(item.target_user_id);
      if (existing) {
        existing.totalVotes += item.vote_count;
      } else {
        voteTotals.set(item.target_user_id, {
          userId: item.target_user_id,
          displayName: item.display_name,
          avatarKey: item.avatar_key,
          totalVotes: item.vote_count,
        });
      }
    }

    if (!unanimousLegend && totalRoundVotes > 0 && positiveResults.length === 1) {
      unanimousLegend = {
        displayName: positiveResults[0].display_name,
        prompt: round.prompt,
      };
    }

    if (!plotTwist && positiveResults.length >= 2) {
      const maxVotes = Math.max(...positiveResults.map((r) => r.vote_count));
      const topTied = positiveResults.filter((r) => r.vote_count === maxVotes);
      if (topTied.length >= 2) {
        plotTwist = {
          tiedNames: topTied.map((r) => r.display_name),
          prompt: round.prompt,
        };
      }
    }
  }

  const sortedTotals = Array.from(voteTotals.values()).sort((a, b) => {
    if (b.totalVotes !== a.totalVotes) return b.totalVotes - a.totalVotes;
    return a.displayName.localeCompare(b.displayName);
  });

  return {
    mostPicked: sortedTotals[0] || null,
    unanimousLegend,
    plotTwist,
  };
}

const CONFETTI_PIECES = [
  { left: "6%", delay: "0ms", color: "bg-emerald-400" },
  { left: "16%", delay: "90ms", color: "bg-amber-300" },
  { left: "28%", delay: "40ms", color: "bg-violet-400" },
  { left: "40%", delay: "140ms", color: "bg-rose-400" },
  { left: "54%", delay: "20ms", color: "bg-amber-400" },
  { left: "66%", delay: "110ms", color: "bg-emerald-300" },
  { left: "78%", delay: "60ms", color: "bg-violet-300" },
  { left: "90%", delay: "150ms", color: "bg-sky-300" },
];

export function CuriosityResultsView({
  drop,
  isRevealing,
  actionError,
  lastRevealedVoter,
  onRevealVoter,
  onPlayNextRound,
  isStartingNextRound = false,
}: CuriosityResultsViewProps) {
  const roundNumber = drop.round_number || 1;
  const totalRounds = drop.total_rounds ?? 3;
  const isMatchComplete = totalRounds > 0 && roundNumber >= totalRounds;
  const nextRoundNumber = roundNumber + 1;
  const isCreator = drop.is_creator ?? true;
  const hostName = drop.host_name || "Host";

  // Deduplicate rounds so each question appears strictly once
  const uniqueRounds = useMemo(() => {
    const seen = new Set<string>();
    return drop.rounds.filter((r) => {
      if (seen.has(r.round_id)) return false;
      seen.add(r.round_id);
      return true;
    });
  }, [drop.rounds]);

  const superlatives = useMemo(
    () => computeRoundSuperlatives(uniqueRounds),
    [uniqueRounds]
  );

  useEffect(() => {
    void triggerSuccessHaptic();
  }, [drop.drop_id, roundNumber]);

  const handleShareResults = async () => {
    await shareRoundResults({
      squadName: drop.group_name,
      roundNumber,
      inviteCode: drop.invite_code,
      mostPickedName: superlatives.mostPicked?.displayName,
      mostPickedVotes: superlatives.mostPicked?.totalVotes,
    });
  };

  const champion = drop.round_leaderboard?.[0] || null;

  const nextActionLabel = isMatchComplete
    ? "Start New Match"
    : totalRounds > 0
    ? `Start Round ${nextRoundNumber} of ${totalRounds}`
    : `Start Round ${nextRoundNumber}`;

  const renderActionRow = (position: "top" | "bottom") => {
    const isTop = position === "top";
    if (!onPlayNextRound && !isCreator) return null;

    return (
      <div
        data-testid={isTop ? "results-action-bar-top" : "results-action-bar-bottom"}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        {isCreator && onPlayNextRound ? (
          <button
            type="button"
            disabled={isStartingNextRound}
            onClick={() => void onPlayNextRound(isMatchComplete)}
            data-testid={isTop ? "play-next-round-button" : "play-next-round-button-bottom"}
            className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl text-sm font-bold text-white bg-gradient-to-r from-emerald-600 to-violet-600 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer shadow-sm disabled:opacity-50"
          >
            {isStartingNextRound ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {isMatchComplete
                    ? "Starting New Match..."
                    : `Starting Round ${nextRoundNumber}...`}
                </span>
              </>
            ) : (
              <>
                {isMatchComplete && <RotateCw className="w-4 h-4" />}
                <span>{nextActionLabel}</span>
                {!isMatchComplete && <ArrowRight className="w-4 h-4" />}
              </>
            )}
          </button>
        ) : (
          <div
            data-testid={isTop ? "waiting-next-round-banner" : "waiting-next-round-banner-bottom"}
            className="flex-1 py-3 px-4 rounded-2xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 text-center"
          >
            {isMatchComplete
              ? `Waiting for ${hostName} to start a new match...`
              : `Waiting for ${hostName} to start Round ${nextRoundNumber}...`}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleShareResults()}
          data-testid={isTop ? "share-results-button" : "share-results-button-bottom"}
          className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl text-xs font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 active:scale-[0.98] transition-all cursor-pointer shrink-0"
        >
          <Share2 className="w-4 h-4" />
          <span>Share Results</span>
        </button>
      </div>
    );
  };

  const hasSuperlatives = Boolean(
    superlatives.mostPicked || superlatives.unanimousLegend || superlatives.plotTwist
  );

  const roundProgressLabel =
    totalRounds > 0
      ? `Round ${roundNumber} of ${totalRounds}`
      : `Round ${roundNumber} • Endless`;

  return (
    <div data-testid="curiosity-results-view" className="space-y-4">
      <style>{`
        @keyframes vibecheckConfettiDrop {
          0% { transform: translateY(-10px) rotate(0deg); opacity: 0; }
          20% { opacity: 1; }
          100% { transform: translateY(72px) rotate(240deg); opacity: 0; }
        }
      `}</style>

      {/* Celebration Hero Banner + Lightweight Confetti */}
      <div
        data-testid="results-celebration-hero"
        className="relative overflow-hidden p-5 rounded-2xl bg-gradient-to-br from-emerald-600 via-violet-600 to-amber-500 text-white shadow-md"
      >
        <div
          data-testid="results-confetti"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden"
        >
          {CONFETTI_PIECES.map((piece, idx) => (
            <span
              key={idx}
              className={`absolute top-0 w-2 h-3 rounded-xs ${piece.color}`}
              style={{
                left: piece.left,
                animation: `vibecheckConfettiDrop 1.8s ease-out ${piece.delay} infinite`,
              }}
            />
          ))}
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold tracking-wide uppercase">
              <Sparkles className="w-3 h-3" />
              <span>
                {drop.group_name} • {roundProgressLabel}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold tracking-tight">
              🎉 Round {roundNumber} Complete! +15 Coins Earned
            </h3>
          </div>
          <div className="shrink-0 px-3 py-1.5 rounded-xl bg-white/15 backdrop-blur-xs text-xs font-bold tabular-nums">
            🪙 {drop.my_coins}
          </div>
        </div>
      </div>

      {/* Match Champion Podium (shown after final round of match) */}
      {isMatchComplete && champion && (
        <div
          data-testid="match-champion-podium"
          className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 via-yellow-50 to-violet-50 border-2 border-amber-300 shadow-sm flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-amber-400 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Crown className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                🏆 Match Champion ({totalRounds}-Round Match)
              </div>
              <div className="text-base font-black text-slate-900 truncate">
                {champion.avatar_emoji ||
                  AVATAR_METAS[champion.avatar_key as AvatarPreset]?.glyph ||
                  "★"}{" "}
                {champion.display_name}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-base font-black text-amber-900 tabular-nums">
              {champion.total_points} pts
            </div>
            <div className="text-[10px] font-semibold text-amber-700">
              Overall Winner
            </div>
          </div>
        </div>
      )}

      {/* Overall Cumulative Match Leaderboard */}
      {drop.round_leaderboard && drop.round_leaderboard.length > 0 && (
        <div
          data-testid="results-round-leaderboard"
          className="p-4 rounded-2xl bg-white border border-violet-200/80 shadow-sm space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-violet-700">
              🏆 Overall Match Leaderboard
            </h4>
            <span className="text-[11px] font-medium text-slate-500">
              {roundProgressLabel}
            </span>
          </div>

          <div className="space-y-2">
            {drop.round_leaderboard.map((entry) => {
              const meta =
                AVATAR_METAS[entry.avatar_key as AvatarPreset] ||
                AVATAR_METAS.avatar_1;
              const glyph = entry.avatar_emoji || meta.glyph;
              const rankLabel = `#${entry.rank}`;
              const thisRoundPts = entry.round_points ?? entry.total_points;

              return (
                <div
                  key={entry.user_id}
                  data-testid={`leaderboard-row-${entry.user_id}`}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 ${
                    entry.rank === 1
                      ? "bg-amber-50/70 border-amber-200"
                      : "bg-slate-50 border-slate-200/70"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-extrabold text-slate-700 w-7 shrink-0 tabular-nums">
                      {rankLabel}
                    </span>
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center text-sm shrink-0 border"
                      style={
                        entry.avatar_color
                          ? {
                              borderColor: entry.avatar_color,
                              backgroundColor: `${entry.avatar_color}20`,
                            }
                          : undefined
                      }
                    >
                      {glyph}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{entry.display_name}</span>
                        {thisRoundPts > 0 && (
                          <span
                            data-testid={`round-delta-${entry.user_id}`}
                            className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold tabular-nums shrink-0"
                          >
                            +{thisRoundPts} pts
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        {entry.spotlight_points > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-violet-100 text-violet-800 text-[10px] font-semibold tabular-nums">
                            Spotlight +{entry.spotlight_points}
                          </span>
                        )}
                        {entry.crowd_reader_points > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-semibold tabular-nums">
                            Crowd Reader +{entry.crowd_reader_points}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums shrink-0">
                    {entry.total_points} pts
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Auto-Generated Party Superlative Badges */}
      {hasSuperlatives && (
        <div
          data-testid="results-superlatives"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
        >
          {superlatives.mostPicked && (
            <div
              data-testid="superlative-most-picked"
              className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                👑 Main Character
              </div>
              <div className="text-sm font-bold text-slate-900">
                {superlatives.mostPicked.displayName}
              </div>
              <div className="text-xs text-amber-800 font-medium tabular-nums">
                Most Picked · {superlatives.mostPicked.totalVotes}{" "}
                {superlatives.mostPicked.totalVotes === 1 ? "vote" : "votes"}
              </div>
            </div>
          )}

          {superlatives.unanimousLegend && (
            <div
              data-testid="superlative-unanimous-legend"
              className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                🎯 Unanimous Legend
              </div>
              <div className="text-sm font-bold text-slate-900">
                {superlatives.unanimousLegend.displayName} (100%)
              </div>
              <div className="text-xs text-emerald-800 line-clamp-2">
                &ldquo;{superlatives.unanimousLegend.prompt}&rdquo;
              </div>
            </div>
          )}

          {superlatives.plotTwist && (
            <div
              data-testid="superlative-plot-twist"
              className="p-3.5 rounded-2xl bg-violet-50 border border-violet-200 space-y-1"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
                🌶️ Plot Twist
              </div>
              <div className="text-sm font-bold text-slate-900">
                Split Decision: {superlatives.plotTwist.tiedNames.join(" & ")}
              </div>
              <div className="text-xs text-violet-800 line-clamp-2">
                &ldquo;{superlatives.plotTwist.prompt}&rdquo;
              </div>
            </div>
          )}
        </div>
      )}

      {/* Primary Play Next Round + Share Results Action Row (Above the Fold) */}
      {renderActionRow("top")}

      {actionError && (
        <div
          role="alert"
          data-testid="reveal-error-banner"
          className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
        >
          {actionError}
        </div>
      )}

      {lastRevealedVoter && (
        <div
          data-testid="newly-revealed-voter-banner"
          className="p-4 rounded-2xl bg-violet-50 border border-violet-200 text-sm text-violet-900 animate-in fade-in duration-200"
        >
          <span className="font-semibold text-violet-700">
            {lastRevealedVoter.display_name}
          </span>{" "}
          picked you on this question.
        </div>
      )}

      {/* Single Non-Duplicated Question Breakdown */}
      <div data-testid="results-question-breakdown" className="space-y-3">
        {uniqueRounds.map((round) => {
          const hasVotesForMe = round.my_votes_received_count > 0;
          const canAffordReveal = drop.my_coins >= 50;

          return (
            <div
              key={round.round_id}
              data-testid={`curiosity-round-${round.question_index}`}
              className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700">
                  Question {round.question_index}
                </span>
                <span className="capitalize">{round.category}</span>
              </div>

              <h4 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug tracking-tight">
                {round.prompt}
              </h4>

              {/* Clean Violet Curiosity Highlight Card (50-coin reveal ONLY when 3+ players) */}
              {hasVotesForMe && (
                <div
                  data-testid={`someone-voted-for-you-${round.question_index}`}
                  className="p-3 rounded-2xl bg-violet-50 border border-violet-200 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-violet-900">
                      👀{" "}
                      {round.my_votes_received_count === 1
                        ? "1 person picked you"
                        : `${round.my_votes_received_count} people picked you`}
                    </div>

                    {drop.member_count >= 3 && round.unrevealed_voters_count > 0 && (
                      <button
                        type="button"
                        disabled={isRevealing || !canAffordReveal}
                        onClick={() => onRevealVoter(round.round_id)}
                        data-testid={`reveal-voter-button-${round.question_index}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed shrink-0"
                      >
                        {isRevealing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : null}
                        <span>
                          {canAffordReveal
                            ? "Reveal Who Picked You (50 Coins)"
                            : "Need 50 Coins"}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Smoothly Expanded Revealed Voters */}
                  {round.revealed_voters.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1 animate-in fade-in duration-200">
                      {round.revealed_voters.map((voter) => {
                        const meta =
                          AVATAR_METAS[voter.avatar_key as AvatarPreset] ||
                          AVATAR_METAS.avatar_1;
                        return (
                          <span
                            key={voter.voter_id}
                            data-testid="revealed-voter-chip"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-violet-200 text-xs font-medium text-slate-900 shadow-2xs"
                          >
                            <span>{meta.glyph}</span>
                            <span>{voter.display_name}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Compact Horizontal Fill-Bar Percentage Rows */}
              {round.results && round.results.length > 0 ? (
                <div className="space-y-1.5">
                  {round.results.map((item) => {
                    const meta =
                      AVATAR_METAS[item.avatar_key as AvatarPreset] ||
                      AVATAR_METAS.avatar_1;
                    return (
                      <div
                        key={item.target_user_id}
                        className="relative h-10 rounded-xl bg-slate-50 border border-slate-200/70 overflow-hidden flex items-center justify-between px-3"
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-violet-500/15 transition-all duration-500"
                          style={{ width: `${item.percentage}%` }}
                        />
                        <span className="relative z-10 text-xs sm:text-sm font-medium text-slate-900 flex items-center gap-2">
                          <span>{meta.glyph}</span>
                          <span>{item.display_name}</span>
                        </span>
                        <span className="relative z-10 text-xs font-semibold text-slate-600 tabular-nums">
                          {item.percentage}% ({item.vote_count})
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Vote on all questions to see results.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Play Next Round + Share Results Action Row */}
      <div className="pt-1">{renderActionRow("bottom")}</div>
    </div>
  );
}

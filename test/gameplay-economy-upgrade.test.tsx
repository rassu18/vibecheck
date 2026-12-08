import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { calculateQuestionPoints } from "@/lib/firebase/points";
import { DailyDropFlow } from "@/components/vibecheck/DailyDropFlow";
import { CuriosityResultsView } from "@/components/vibecheck/CuriosityResultsView";
import { ProfileStatsBar } from "@/components/vibecheck/ProfileStatsBar";
import type { GetOrCreateDailyDropResult } from "@/lib/firebase/types";
import type { Profile } from "@/lib/hooks/useProfile";

// Mock Firestore for unit tests of service functions
const mockGetDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockRunTransaction = vi.fn();

vi.mock("firebase/firestore", async () => {
  const actual = await vi.importActual<typeof import("firebase/firestore")>("firebase/firestore");
  return {
    ...actual,
    doc: vi.fn((_db, ...segments: string[]) => ({ path: segments.join("/") })),
    getDoc: (...args: unknown[]) => mockGetDoc(...args),
    updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
    runTransaction: (...args: unknown[]) => mockRunTransaction(...args),
  };
});

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseDb: () => ({}),
  getFirebaseAuth: () => ({ currentUser: null }),
}));

describe("Gameplay & Economy Upgrade", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("1. Dual-Reward Points System (calculateQuestionPoints)", () => {
    it("awards +50/vote, +50 Majority Crown, and +100 Crowd-Reader points", () => {
      const pts = calculateQuestionPoints([
        { voterUid: "alice", targetUid: "bob" },
        { voterUid: "bob", targetUid: "bob" },
        { voterUid: "carol", targetUid: "alice" },
      ]);

      // Bob received 2 votes (maxVotes=2): 100 spotlight + 50 majority + 100 crowd-reader (voted bob) = 250
      expect(pts.bob).toEqual({
        spotlightPoints: 100,
        majorityBonus: 50,
        crowdReaderPoints: 100,
        totalPoints: 250,
        votesReceived: 2,
      });

      // Alice received 1 vote (50 spotlight) + voted for Bob (+100 crowd-reader) = 150
      expect(pts.alice).toEqual({
        spotlightPoints: 50,
        majorityBonus: 0,
        crowdReaderPoints: 100,
        totalPoints: 150,
        votesReceived: 1,
      });

      // Carol received 0 votes and voted for Alice (not top-voted)
      expect(pts.carol).toBeUndefined();
    });

    it("handles ties by awarding Majority Crown (+50) and Crowd-Reader (+100) to all tied top targets and their voters", () => {
      const pts = calculateQuestionPoints([
        { voterUid: "alice", targetUid: "bob" },
        { voterUid: "bob", targetUid: "alice" },
      ]);

      expect(pts.alice.majorityBonus).toBe(50);
      expect(pts.alice.crowdReaderPoints).toBe(100);
      expect(pts.alice.totalPoints).toBe(200);

      expect(pts.bob.majorityBonus).toBe(50);
      expect(pts.bob.crowdReaderPoints).toBe(100);
      expect(pts.bob.totalPoints).toBe(200);
    });

    it("returns empty map when 0 votes are cast", () => {
      expect(calculateQuestionPoints([])).toEqual({});
    });
  });

  describe("2. Strict Vote Gate, 15s Timer & AFK Penalty", () => {
    const baseDrop: GetOrCreateDailyDropResult = {
      drop_id: "sq1_round_1",
      drop_date: "round_1",
      group_id: "sq1",
      group_name: "Test Room",
      invite_code: "ABCDE",
      invite_token: "tok",
      region: "GLOBAL",
      game_status: "playing",
      current_question_index: 0,
      question_revealed: false,
      question_started_at: Date.now(),
      active_member_ids: ["u1", "u2"],
      is_late_joiner: false,
      is_creator: true,
      host_name: "Host",
      round_number: 1,
      group_streak: 1,
      member_count: 2,
      is_solo_demo: false,
      total_questions: 5,
      completed_count: 0,
      has_completed_drop: false,
      waiting_for_count: 2,
      my_coins: 100,
      my_current_streak: 1,
      my_longest_streak: 1,
      rounds: [
        {
          round_id: "round_1__0",
          question_index: 1,
          category: "food",
          prompt: "Who eats the last slice?",
          tone: "playful",
          my_vote_target_id: "u2",
          has_voted: true,
          voted_count: 1,
          candidates: [
            { user_id: "u1", display_name: "Host", avatar_key: "avatar_1" },
            { user_id: "u2", display_name: "Alex", avatar_key: "avatar_2" },
          ],
          my_votes_received_count: 0,
          unrevealed_voters_count: 0,
          revealed_voters: [],
          results: null,
        },
      ],
    };

    it("locks reveal and hides Next Question until all active players vote or timer expires", () => {
      render(
        <DailyDropFlow
          drop={baseDrop}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          onSubmitVote={vi.fn()}
          onViewResults={vi.fn()}
          onAdvanceQuestion={vi.fn()}
        />
      );

      expect(screen.queryByTestId("reveal-and-next-button")).not.toBeInTheDocument();
      expect(screen.queryByTestId("next-question-button")).not.toBeInTheDocument();
      expect(screen.getByTestId("waiting-for-votes-banner")).toHaveTextContent(
        "Waiting for 1 player to lock in their vote... (1/2"
      );
      expect(screen.getByTestId("question-timer-pill")).toBeInTheDocument();
    });

    it("shows late-joiner waiting banner when is_late_joiner is true", () => {
      render(
        <DailyDropFlow
          drop={{ ...baseDrop, is_late_joiner: true }}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          onSubmitVote={vi.fn()}
          onViewResults={vi.fn()}
        />
      );

      expect(screen.getByTestId("late-joiner-waiting-banner")).toHaveTextContent(
        "Round in progress — you'll join automatically for the next round!"
      );
    });

    it("triggers onQuestionTimeout when 15s timer expires and displays No votes cast banner when 0 votes", async () => {
      vi.useFakeTimers();
      const now = 1_700_000_000_000;
      vi.setSystemTime(now);
      const mockTimeout = vi.fn().mockResolvedValue({ penaltyApplied: true, coinsDeducted: 10 });

      render(
        <DailyDropFlow
          drop={{
            ...baseDrop,
            question_started_at: now,
            rounds: [{ ...baseDrop.rounds[0], has_voted: false, my_vote_target_id: null, voted_count: 0 }],
          }}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          timeoutPenaltyToast="Time's up! -10 coins for missing the vote"
          onSubmitVote={vi.fn()}
          onViewResults={vi.fn()}
          onAdvanceQuestion={vi.fn()}
          onQuestionTimeout={mockTimeout}
        />
      );

      expect(screen.getByTestId("timeout-penalty-toast")).toHaveTextContent(
        "Time's up! -10 coins for missing the vote"
      );

      await act(async () => {
        vi.advanceTimersByTime(15_250);
      });

      expect(mockTimeout).toHaveBeenCalledWith(0);
    });

    it("blocks advanceLobbyQuestion when votesCount < activeMemberIds.length even after 15s", async () => {
      const { advanceLobbyQuestion } = await import("@/lib/firebase/service");

      mockGetDoc
        .mockResolvedValueOnce({
          exists: () => true,
          data: () => ({
            createdBy: "u1",
            memberIds: ["u1", "u2"],
            activeMemberIds: ["u1", "u2"],
            currentQuestionIndex: 0,
            questionRevealed: false,
            questionStartedAt: Date.now() - 20_000,
            activeDropKey: "round_1",
            roundCounter: 1,
          }),
        })
        .mockResolvedValueOnce({
          exists: () => true,
          data: () => ({
            questions: [{ id: "q1", totalVotes: 1 }],
          }),
        });

      await expect(advanceLobbyQuestion("u1", "sq1")).rejects.toThrow(
        /Waiting for all players to vote before revealing results/i
      );
      expect(mockUpdateDoc).not.toHaveBeenCalled();
    });

    it("handleQuestionTimeout deducts 10 coins floored at 0 once and keeps voting open (questionRevealed=false)", async () => {
      const { handleQuestionTimeout } = await import("@/lib/firebase/service");

      let storedCoins = 5;
      let penalizedKeys: string[] = [];
      const txUpdates: Array<{ path: string; data: Record<string, unknown> }> = [];
      mockRunTransaction.mockImplementation(async (_db, fn) => {
        const tx = {
          get: vi.fn(
            async (ref: {
              path: string;
            }): Promise<{ exists: () => boolean; data?: () => Record<string, unknown> }> => {
              if (ref.path === "squads/sq1") {
                return {
                  exists: () => true,
                  data: () => ({
                    gameStatus: "playing",
                    currentQuestionIndex: 0,
                    questionRevealed: false,
                    activeDropKey: "round_1",
                    roundCounter: 1,
                    activeMemberIds: ["u1", "u2"],
                  }),
                };
              }
              if (ref.path === "users/u1") {
                return {
                  exists: () => true,
                  data: () => ({
                    coins: storedCoins,
                    penalizedDropQuestions: penalizedKeys,
                  }),
                };
              }
              return { exists: () => false };
            }
          ),
          update: vi.fn((ref: { path: string }, data: Record<string, unknown>) => {
            txUpdates.push({ path: ref.path, data });
            if (ref.path === "users/u1") {
              storedCoins = Number(data.coins);
              penalizedKeys = data.penalizedDropQuestions as string[];
            }
          }),
        };
        return fn(tx);
      });

      const res1 = await handleQuestionTimeout("u1", "sq1", 0);
      expect(res1.penaltyApplied).toBe(true);
      expect(res1.revealed).toBe(false);
      expect(res1.newCoins).toBe(0);
      expect(txUpdates).toContainEqual(
        expect.objectContaining({
          path: "users/u1",
          data: expect.objectContaining({ coins: 0 }),
        })
      );
      // Does NOT auto-reveal the question
      expect(txUpdates.some((u) => u.path === "squads/sq1")).toBe(false);

      // Second call for same question does NOT double-charge
      const res2 = await handleQuestionTimeout("u1", "sq1", 0);
      expect(res2.penaltyApplied).toBe(false);
      expect(res2.coinsDeducted).toBe(0);
    });
  });

  describe("3. Daily Login Bonus & Round Leaderboard UI", () => {
    it("awards +10 coins and +50 points once per calendar day", async () => {
      const { claimDailyLoginBonus } = await import("@/lib/firebase/service");

      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, "0");
      const dd = String(now.getDate()).padStart(2, "0");
      const todayKey = `${yyyy}-${mm}-${dd}`;

      let storedUser = { coins: 100, totalPoints: 0, lastLoginDate: null as string | null };
      mockRunTransaction.mockImplementation(async (_db, fn) => {
        const tx = {
          get: vi.fn(async () => ({
            exists: () => true,
            data: () => storedUser,
          })),
          update: vi.fn((_ref, data: Record<string, unknown>) => {
            storedUser = {
              coins: Number(data.coins),
              totalPoints: Number(data.totalPoints),
              lastLoginDate: String(data.lastLoginDate),
            };
          }),
        };
        return fn(tx);
      });

      const first = await claimDailyLoginBonus("u1");
      expect(first.awarded).toBe(true);
      expect(first.newCoins).toBe(110);
      expect(first.newTotalPoints).toBe(50);
      expect(first.lastLoginDate).toBe(todayKey);

      const second = await claimDailyLoginBonus("u1");
      expect(second.awarded).toBe(false);
      expect(second.newCoins).toBe(110);
      expect(second.newTotalPoints).toBe(50);
    });

    it("renders totalPoints pill and daily check-in toast in ProfileStatsBar", () => {
      const profile: Profile = {
        id: "u1",
        display_name: "NeonFox",
        avatar_key: "avatar_1",
        is_anonymous: true,
        coins: 110,
        total_points: 50,
        current_streak: 1,
        longest_streak: 1,
        created_at: "",
        updated_at: "",
      };

      render(
        <ProfileStatsBar
          profile={profile}
          dailyBonusToast="🎁 Daily Check-In: +10 Coins & +50 Points!"
          initializeGuest={vi.fn()}
        />
      );

      expect(screen.getByTestId("points-balance-pill")).toHaveTextContent("50");
      expect(screen.getByTestId("coin-balance-pill")).toHaveTextContent("110");
      expect(screen.getByTestId("daily-login-bonus-toast")).toHaveTextContent(
        "🎁 Daily Check-In: +10 Coins & +50 Points!"
      );
    });

    it("renders ranked Round Leaderboard in CuriosityResultsView", () => {
      const dropWithLeaderboard: GetOrCreateDailyDropResult = {
        drop_id: "sq1_round_1",
        drop_date: "round_1",
        group_id: "sq1",
        group_name: "Test Room",
        invite_code: "ABCDE",
        invite_token: "tok",
        region: "GLOBAL",
        game_status: "results",
        is_creator: true,
        round_number: 1,
        group_streak: 1,
        member_count: 2,
        is_solo_demo: false,
        total_questions: 1,
        completed_count: 1,
        has_completed_drop: true,
        waiting_for_count: 0,
        my_coins: 115,
        my_current_streak: 1,
        my_longest_streak: 1,
        round_leaderboard: [
          {
            user_id: "u2",
            display_name: "Alex",
            avatar_key: "avatar_2",
            total_points: 250,
            spotlight_points: 100,
            crowd_reader_points: 100,
            majority_crowns: 1,
            rank: 1,
          },
          {
            user_id: "u1",
            display_name: "NeonFox",
            avatar_key: "avatar_1",
            total_points: 150,
            spotlight_points: 50,
            crowd_reader_points: 100,
            majority_crowns: 0,
            rank: 2,
          },
        ],
        rounds: [],
      };

      render(
        <CuriosityResultsView
          drop={dropWithLeaderboard}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={vi.fn()}
        />
      );

      expect(screen.getByTestId("results-round-leaderboard")).toBeInTheDocument();
      expect(screen.getByTestId("leaderboard-row-u2")).toHaveTextContent("#1");
      expect(screen.getByTestId("leaderboard-row-u2")).toHaveTextContent("250 pts");
      expect(screen.getByTestId("leaderboard-row-u1")).toHaveTextContent("#2");
      expect(screen.getByTestId("leaderboard-row-u1")).toHaveTextContent("150 pts");
    });

    it("firestore.rules allows AFK penalty floor at 0, +10 daily bonus, and monotonic totalPoints", () => {
      const rulesPath = path.resolve(__dirname, "../firestore.rules");
      const rules = fs.readFileSync(rulesPath, "utf8");
      expect(rules).toContain("request.resource.data.coins == resource.data.coins + 10");
      expect(rules).toContain("request.resource.data.coins >= 0");
      expect(rules).toContain("request.resource.data.coins >= resource.data.coins - 10");
      expect(rules).toContain("request.resource.data.totalPoints >=");
    });
  });
});

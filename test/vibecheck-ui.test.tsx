import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { ProfileStatsBar } from "@/components/vibecheck/ProfileStatsBar";
import { SquadsDashboard, buildWhatsAppShareUrl } from "@/components/vibecheck/SquadsDashboard";
import { DailyDropFlow } from "@/components/vibecheck/DailyDropFlow";
import {
  CuriosityResultsView,
  computeRoundSuperlatives,
} from "@/components/vibecheck/CuriosityResultsView";
import { selectRegionalDailyQuestions } from "@/lib/firebase/questions";
import { AvatarPickerModal } from "@/components/AvatarPickerModal";
import { VibeCheckHomeSection } from "@/components/vibecheck/VibeCheckHomeSection";
import { RoomLobbyView } from "@/components/RoomLobbyView";
import { SquadLeaderboardTab } from "@/components/vibecheck/SquadLeaderboardTab";
import { VibeCheckSquadView } from "@/components/vibecheck/VibeCheckSquadView";
import * as useDailyDropModule from "@/lib/hooks/useDailyDrop";
import * as useProfileModule from "@/lib/hooks/useProfile";
import * as useSquadsListModule from "@/lib/hooks/useSquadsList";
import * as useRoomLobbyModule from "@/lib/hooks/useRoomLobby";
import type { Profile } from "@/lib/hooks/useProfile";
import type {
  GetOrCreateDailyDropResult,
  GetSquadLeaderboardResult,
} from "@/lib/firebase/types";

const mockRouterPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockRouterPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
}));

describe("VibeCheck: Squad Polls UI Components", () => {
  const userId = "11111111-1111-1111-1111-111111111111";
  const friendId = "22222222-2222-2222-2222-222222222222";
  const groupId = "33333333-3333-3333-3333-333333333333";

  const mockProfile: Profile = {
    id: userId,
    display_name: "NeonFox",
    avatar_key: "avatar_2",
    is_anonymous: true,
    coins: 115,
    current_streak: 4,
    longest_streak: 7,
    created_at: "2026-11-26T00:00:00Z",
    updated_at: "2026-11-26T00:00:00Z",
  };

  const mockDrop: GetOrCreateDailyDropResult = {
    drop_id: "drop-1",
    drop_date: "2026-11-27",
    group_id: groupId,
    group_name: "Midnight Crew",
    invite_code: "K7M9P",
    invite_token: "token1234567",
    group_streak: 3,
    member_count: 4,
    is_solo_demo: false,
    total_questions: 3,
    completed_count: 0,
    has_completed_drop: false,
    waiting_for_count: 2,
    my_coins: 115,
    my_current_streak: 4,
    my_longest_streak: 7,
    rounds: [
      {
        round_id: "round-1",
        question_index: 1,
        category: "food",
        prompt: "Who takes 45 minutes just to order food?",
        tone: "playful",
        my_vote_target_id: null,
        has_voted: false,
        candidates: [
          { user_id: friendId, display_name: "Alex", avatar_key: "avatar_1" },
          { user_id: "4444", display_name: "Sam", avatar_key: "avatar_3" },
        ],
        my_votes_received_count: 2,
        unrevealed_voters_count: 2,
        revealed_voters: [],
        results: null,
      },
      {
        round_id: "round-2",
        question_index: 2,
        category: "entertainment",
        prompt: "Who is most likely to survive a zombie apocalypse by befriending the zombies?",
        tone: "absurd",
        my_vote_target_id: null,
        has_voted: false,
        candidates: [
          { user_id: friendId, display_name: "Alex", avatar_key: "avatar_1" },
        ],
        my_votes_received_count: 0,
        unrevealed_voters_count: 0,
        revealed_voters: [],
        results: null,
      },
      {
        round_id: "round-3",
        question_index: 3,
        category: "travel",
        prompt: "Who is most likely to pack three suitcases for a weekend trip?",
        tone: "playful",
        my_vote_target_id: null,
        has_voted: false,
        candidates: [
          { user_id: friendId, display_name: "Alex", avatar_key: "avatar_1" },
        ],
        my_votes_received_count: 0,
        unrevealed_voters_count: 0,
        revealed_voters: [],
        results: null,
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. ProfileStatsBar", () => {
    it("displays live coin balance and opens profile editor", () => {
      render(
        <ProfileStatsBar
          profile={mockProfile}
          initializeGuest={vi.fn()}
          updateProfile={vi.fn()}
        />
      );

      expect(screen.getByTestId("coin-balance-pill")).toHaveTextContent("115");
      expect(screen.queryByTestId("streak-pill")).not.toBeInTheDocument();
      expect(screen.getByTestId("profile-settings-button")).toBeInTheDocument();
    });
  });

  describe("2. SquadsDashboard & WhatsApp Deep-Link", () => {
    it("renders Start a Game, Recent Rooms, 5-char code, WhatsApp link, and Join via Code form", () => {
      const waUrl = buildWhatsAppShareUrl("Midnight Crew", "K7M9P", "token1234567");
      expect(waUrl).toContain("https://wa.me/?text=");
      expect(waUrl).toContain("K7M9P");

      render(
        <SquadsDashboard
          isLoading={false}
          onCreateSquadClick={vi.fn()}
          squads={[
            {
              id: groupId,
              name: "Midnight Crew",
              invite_token: "token1234567",
              invite_code: "K7M9P",
              group_streak: 3,
              member_count: 4,
              status_badge: "new_drop",
              waiting_count: 2,
              role: "creator",
            },
          ]}
        />
      );

      expect(screen.getByText("Start a Game")).toBeInTheDocument();
      expect(screen.getByText("Recent Rooms")).toBeInTheDocument();
      expect(screen.getByText("Midnight Crew")).toBeInTheDocument();
      expect(screen.getByText("K7M9P")).toBeInTheDocument();
      expect(screen.getByText("4 players")).toBeInTheDocument();
      expect(screen.getByTestId(`whatsapp-share-${groupId}`)).toHaveAttribute(
        "href",
        expect.stringContaining("https://wa.me/?text=")
      );

      const input = screen.getByTestId("join-via-code-input");
      fireEvent.change(input, { target: { value: "abc23" } });
      expect(input).toHaveValue("ABC23");
    });
  });

  describe("3. DailyDropFlow (3-Card Sequence & Solo Demo)", () => {
    it("submits vote on candidate tap and advances through daily drop questions", async () => {
      const mockVote = vi.fn().mockResolvedValue({ success: true });

      render(
        <DailyDropFlow
          drop={mockDrop}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          onSubmitVote={mockVote}
          onViewResults={vi.fn()}
        />
      );

      expect(screen.getByText("Who takes 45 minutes just to order food?")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId(`daily-candidate-${friendId}`));

      await waitFor(() => {
        expect(mockVote).toHaveBeenCalledWith("round-1", friendId);
      });
    });

    it("renders Question 1 of 3 progress, instant crowd results after voting, and Next Question button", () => {
      const votedRound1 = {
        ...mockDrop,
        rounds: [
          {
            ...mockDrop.rounds[0],
            has_voted: true,
            my_vote_target_id: friendId,
            results: [
              {
                target_user_id: friendId,
                display_name: "Alex",
                avatar_key: "avatar_1",
                vote_count: 1,
                percentage: 100,
              },
            ],
          },
          mockDrop.rounds[1],
          mockDrop.rounds[2],
        ],
      };

      render(
        <DailyDropFlow
          drop={votedRound1}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          onSubmitVote={vi.fn()}
          onViewResults={vi.fn()}
        />
      );

      expect(screen.getByText("Question 2 of 3")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Question 1 of 3" }));
      expect(screen.getByTestId("instant-crowd-results")).toBeInTheDocument();
      expect(screen.getByTestId("next-question-button")).toHaveTextContent("Next Question");
    });

    it("advances cleanly from Q1 -> Q2 -> Q3 -> Results via Next Question button", async () => {
      const mockViewResults = vi.fn();
      const allVotedDrop: GetOrCreateDailyDropResult = {
        ...mockDrop,
        game_status: "playing",
        has_completed_drop: false,
        rounds: mockDrop.rounds.map((r) => ({
          ...r,
          has_voted: true,
          my_vote_target_id: friendId,
          results: [
            {
              target_user_id: friendId,
              display_name: "Alex",
              avatar_key: "avatar_1",
              vote_count: 2,
              percentage: 100,
            },
          ],
        })),
      };

      render(
        <DailyDropFlow
          drop={allVotedDrop}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          onSubmitVote={vi.fn()}
          onViewResults={mockViewResults}
        />
      );

      expect(screen.getByText("Question 1 of 3")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("next-question-button"));

      expect(screen.getByText("Question 2 of 3")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("next-question-button"));

      expect(screen.getByText("Question 3 of 3")).toBeInTheDocument();
      expect(screen.getByTestId("next-question-button")).toHaveTextContent("See Final Results");
      fireEvent.click(screen.getByTestId("next-question-button"));
      expect(mockViewResults).toHaveBeenCalledTimes(1);
    });

    it("advances cleanly across a full 5-question round (Q1 -> Q5 -> Results)", () => {
      const mockViewResults = vi.fn();
      const fiveRounds = Array.from({ length: 5 }, (_, idx) => ({
        ...mockDrop.rounds[idx % mockDrop.rounds.length],
        round_id: `round-${idx + 1}`,
        question_index: idx + 1,
        has_voted: true,
        my_vote_target_id: friendId,
        results: [
          {
            target_user_id: friendId,
            display_name: "Alex",
            avatar_key: "avatar_1",
            vote_count: 2,
            percentage: 100,
          },
        ],
      }));

      const fiveQuestionDrop: GetOrCreateDailyDropResult = {
        ...mockDrop,
        total_questions: 5,
        completed_count: 5,
        game_status: "playing",
        has_completed_drop: false,
        rounds: fiveRounds,
      };

      render(
        <DailyDropFlow
          drop={fiveQuestionDrop}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          onSubmitVote={vi.fn()}
          onViewResults={mockViewResults}
        />
      );

      for (let q = 1; q <= 4; q++) {
        expect(screen.getByText(`Question ${q} of 5`)).toBeInTheDocument();
        expect(screen.getByTestId("next-question-button")).toHaveTextContent("Next Question");
        fireEvent.click(screen.getByTestId("next-question-button"));
      }

      expect(screen.getByText("Question 5 of 5")).toBeInTheDocument();
      expect(screen.getByTestId("next-question-button")).toHaveTextContent("See Final Results");
      fireEvent.click(screen.getByTestId("next-question-button"));
      expect(mockViewResults).toHaveBeenCalledTimes(1);
    });

    it("displays +15 Coins celebration when drop is completed", () => {
      const mockViewResults = vi.fn();
      render(
        <DailyDropFlow
          drop={{ ...mockDrop, has_completed_drop: true, completed_count: 3 }}
          isVoting={false}
          actionError={null}
          lastCompletionReward={{ coinsAwarded: 15, newStreak: 5 }}
          onSubmitVote={vi.fn()}
          onViewResults={mockViewResults}
        />
      );

      const celebration = screen.getByTestId("daily-drop-completed-celebration");
      expect(celebration).toBeInTheDocument();
      expect(celebration).toHaveTextContent("+15 Coins");
      fireEvent.click(screen.getByTestId("view-daily-results-button"));
      expect(mockViewResults).toHaveBeenCalledTimes(1);
    });

    it("keeps voting open after 15s timeout, resets timer to 15s and clears Time's up banner on Q2", async () => {
      vi.useFakeTimers();
      try {
        const t0 = 1_700_000_000_000;
        vi.setSystemTime(t0);
        const mockTimeout = vi
          .fn()
          .mockResolvedValue({ penaltyApplied: true, coinsDeducted: 10 });
        const mockSubmit = vi.fn().mockResolvedValue({ success: true });

        const q1OpenDrop: GetOrCreateDailyDropResult = {
          ...mockDrop,
          game_status: "playing",
          round_number: 1,
          current_question_index: 0,
          question_revealed: false,
          question_started_at: t0,
          active_member_ids: [userId, friendId],
          member_count: 2,
          has_completed_drop: false,
          rounds: mockDrop.rounds.map((r) => ({
            ...r,
            has_voted: false,
            my_vote_target_id: null,
            voted_count: 1,
            results: null,
          })),
        };

        const { rerender } = render(
          <DailyDropFlow
            drop={q1OpenDrop}
            isVoting={false}
            actionError={null}
            lastCompletionReward={null}
            onSubmitVote={mockSubmit}
            onViewResults={vi.fn()}
            onAdvanceQuestion={vi.fn()}
            onQuestionTimeout={mockTimeout}
          />
        );

        expect(screen.getByTestId("question-timer-pill")).toHaveTextContent("15s");

        // Advance 15.25s: timeout fires once, warning banner appears, voting stays open!
        await act(async () => {
          vi.advanceTimersByTime(15_250);
        });

        expect(mockTimeout).toHaveBeenCalledTimes(1);
        expect(mockTimeout).toHaveBeenCalledWith(0);
        expect(screen.getByTestId("timeout-penalty-toast")).toHaveTextContent(
          "Time's up! -10 coins"
        );
        expect(screen.queryByTestId("instant-crowd-results")).not.toBeInTheDocument();
        expect(screen.getByTestId(`daily-candidate-${friendId}`)).toBeEnabled();

        // Once Player 2 votes, results reveal and Next Question is enabled
        rerender(
          <DailyDropFlow
            drop={{
              ...q1OpenDrop,
              question_revealed: true,
              rounds: [
                {
                  ...q1OpenDrop.rounds[0],
                  has_voted: true,
                  my_vote_target_id: friendId,
                  voted_count: 2,
                  results: [
                    {
                      target_user_id: friendId,
                      display_name: "Alex",
                      avatar_key: "avatar_1",
                      vote_count: 2,
                      percentage: 100,
                    },
                  ],
                },
                q1OpenDrop.rounds[1],
                q1OpenDrop.rounds[2],
              ],
            }}
            isVoting={false}
            actionError={null}
            lastCompletionReward={null}
            onSubmitVote={mockSubmit}
            onViewResults={vi.fn()}
            onAdvanceQuestion={vi.fn()}
            onQuestionTimeout={mockTimeout}
          />
        );

        expect(screen.getByTestId("instant-crowd-results")).toBeInTheDocument();
        expect(screen.getByTestId("next-question-button")).toBeEnabled();

        // Advance to Question 2 with fresh question_started_at: timer resets to 15s & banner clears!
        const t1 = Date.now();
        rerender(
          <DailyDropFlow
            drop={{
              ...q1OpenDrop,
              current_question_index: 1,
              question_revealed: false,
              question_started_at: t1,
            }}
            isVoting={false}
            actionError={null}
            lastCompletionReward={null}
            onSubmitVote={mockSubmit}
            onViewResults={vi.fn()}
            onAdvanceQuestion={vi.fn()}
            onQuestionTimeout={mockTimeout}
          />
        );

        expect(screen.getByTestId("question-timer-pill")).toHaveTextContent("15s");
        expect(screen.queryByTestId("timeout-penalty-toast")).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("4. CuriosityResultsView (Anonymous Percentages & 50-Coin Reveal)", () => {
    it("renders anonymous percentages, 'Someone voted for you!' card, and 50-coin reveal button", async () => {
      const mockReveal = vi.fn().mockResolvedValue({ success: true });
      const completedDrop: GetOrCreateDailyDropResult = {
        ...mockDrop,
        has_completed_drop: true,
        my_coins: 80,
        rounds: [
          {
            ...mockDrop.rounds[0],
            has_voted: true,
            results: [
              {
                target_user_id: userId,
                display_name: "NeonFox",
                avatar_key: "avatar_2",
                vote_count: 2,
                percentage: 67,
              },
              {
                target_user_id: friendId,
                display_name: "Alex",
                avatar_key: "avatar_1",
                vote_count: 1,
                percentage: 33,
              },
            ],
          },
        ],
      };

      render(
        <CuriosityResultsView
          drop={completedDrop}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={mockReveal}
        />
      );

      expect(screen.getByTestId("someone-voted-for-you-1")).toBeInTheDocument();
      expect(screen.getByText(/2 people picked you/)).toBeInTheDocument();
      expect(screen.getByText("67% (2)")).toBeInTheDocument();

      const revealBtn = screen.getByTestId("reveal-voter-button-1");
      expect(revealBtn).not.toBeDisabled();
      fireEvent.click(revealBtn);

      await waitFor(() => {
        expect(mockReveal).toHaveBeenCalledWith("round-1");
      });
    });

    it("disables reveal button when user has fewer than 50 coins", () => {
      render(
        <CuriosityResultsView
          drop={{ ...mockDrop, my_coins: 30 }}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={vi.fn()}
        />
      );

      const revealBtn = screen.getByTestId("reveal-voter-button-1");
      expect(revealBtn).toBeDisabled();
      expect(revealBtn).toHaveTextContent("Need 50 Coins");
    });

    it("renders Start Round 2 of 3 button for host and invokes onPlayNextRound", async () => {
      const mockNextRound = vi.fn().mockResolvedValue({ success: true });
      render(
        <CuriosityResultsView
          drop={{ ...mockDrop, round_number: 1, total_rounds: 3, is_creator: true }}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={vi.fn()}
          onPlayNextRound={mockNextRound}
        />
      );

      const nextRoundBtn = screen.getByTestId("play-next-round-button");
      expect(nextRoundBtn).toHaveTextContent("Start Round 2 of 3");
      expect(screen.getByTestId("play-next-round-button-bottom")).toHaveTextContent("Start Round 2 of 3");
      fireEvent.click(nextRoundBtn);

      await waitFor(() => {
        expect(mockNextRound).toHaveBeenCalledWith(false);
      });
    });

    it("renders Match Champion podium, cumulative +round_points delta, and Start New Match after Round 3 of 3", async () => {
      const mockNextRound = vi.fn().mockResolvedValue({ success: true });
      render(
        <CuriosityResultsView
          drop={{
            ...mockDrop,
            round_number: 3,
            total_rounds: 3,
            is_creator: true,
            round_leaderboard: [
              {
                user_id: friendId,
                display_name: "Alex",
                avatar_key: "avatar_1",
                avatar_emoji: "🦁",
                avatar_color: "#7C3AED",
                total_points: 750,
                round_points: 250,
                spotlight_points: 150,
                crowd_reader_points: 100,
                majority_crowns: 1,
                rank: 1,
              },
              {
                user_id: userId,
                display_name: "NeonFox",
                avatar_key: "avatar_2",
                total_points: 450,
                round_points: 150,
                spotlight_points: 50,
                crowd_reader_points: 100,
                majority_crowns: 0,
                rank: 2,
              },
            ],
          }}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={vi.fn()}
          onPlayNextRound={mockNextRound}
        />
      );

      expect(screen.getByTestId("match-champion-podium")).toHaveTextContent("Match Champion");
      expect(screen.getByTestId("match-champion-podium")).toHaveTextContent("Alex");
      expect(screen.getByTestId("match-champion-podium")).toHaveTextContent("750 pts");
      expect(screen.getByTestId(`round-delta-${friendId}`)).toHaveTextContent("+250 pts");

      const newMatchBtn = screen.getByTestId("play-next-round-button");
      expect(newMatchBtn).toHaveTextContent("Start New Match");
      fireEvent.click(newMatchBtn);

      await waitFor(() => {
        expect(mockNextRound).toHaveBeenCalledWith(true);
      });
    });

    it("excludes all usedQuestionIds across Round 1, Round 2, and Round 3 with zero repeats", () => {
      const r1 = selectRegionalDailyQuestions("IN", 5, []);
      const used1 = r1.map((q) => q.id);
      const r2 = selectRegionalDailyQuestions("IN", 5, used1);
      const used2 = [...used1, ...r2.map((q) => q.id)];
      const r3 = selectRegionalDailyQuestions("IN", 5, used2);

      const all15 = [...r1, ...r2, ...r3].map((q) => q.id);
      expect(new Set(all15).size).toBe(15);
    });

    it("lets players pick a custom emoji avatar and ring color in AvatarPickerModal", async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();

      render(
        <AvatarPickerModal
          isOpen={true}
          onClose={onClose}
          initialEmoji="🦊"
          initialColor="#10B981"
          onSave={onSave}
        />
      );

      fireEvent.click(screen.getByTestId("avatar-emoji-🦁"));
      fireEvent.click(screen.getByTestId("avatar-color-violet"));
      fireEvent.click(screen.getByTestId("save-avatar-button"));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith("🦁", "#7C3AED");
        expect(onClose).toHaveBeenCalledTimes(1);
      });
    });

    it("renders Waiting for host message for guests on Results", () => {
      render(
        <CuriosityResultsView
          drop={{
            ...mockDrop,
            round_number: 2,
            is_creator: false,
            host_name: "Rohan",
          }}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={vi.fn()}
          onPlayNextRound={vi.fn()}
        />
      );

      expect(screen.getByTestId("waiting-next-round-banner")).toHaveTextContent(
        "Waiting for Rohan to start Round 3..."
      );
      expect(screen.queryByTestId("play-next-round-button")).not.toBeInTheDocument();
    });

    it("computes superlatives (Most Picked, Unanimous Legend, Plot Twist) and deduplicates 5-question breakdown", () => {
      const baseRound = mockDrop.rounds[0];
      const fiveRounds = [
        {
          ...baseRound,
          round_id: "r1",
          question_index: 1,
          prompt: "Who always orders extra fries?",
          results: [
            { target_user_id: friendId, display_name: "Alex", avatar_key: "avatar_1", vote_count: 3, percentage: 100 },
          ],
        },
        {
          ...baseRound,
          round_id: "r2",
          question_index: 2,
          prompt: "Who forgets their keys most often?",
          results: [
            { target_user_id: friendId, display_name: "Alex", avatar_key: "avatar_1", vote_count: 2, percentage: 50 },
            { target_user_id: userId, display_name: "NeonFox", avatar_key: "avatar_2", vote_count: 2, percentage: 50 },
          ],
        },
        {
          ...baseRound,
          round_id: "r3",
          question_index: 3,
          prompt: "Who is always 10 minutes late?",
          results: [
            { target_user_id: friendId, display_name: "Alex", avatar_key: "avatar_1", vote_count: 2, percentage: 67 },
            { target_user_id: userId, display_name: "NeonFox", avatar_key: "avatar_2", vote_count: 1, percentage: 33 },
          ],
        },
        {
          ...baseRound,
          round_id: "r4",
          question_index: 4,
          prompt: "Who picks the roadtrip playlist?",
          results: [
            { target_user_id: userId, display_name: "NeonFox", avatar_key: "avatar_2", vote_count: 2, percentage: 67 },
            { target_user_id: friendId, display_name: "Alex", avatar_key: "avatar_1", vote_count: 1, percentage: 33 },
          ],
        },
        {
          ...baseRound,
          round_id: "r5",
          question_index: 5,
          prompt: "Who survives a zombie apocalypse?",
          results: [
            { target_user_id: friendId, display_name: "Alex", avatar_key: "avatar_1", vote_count: 2, percentage: 67 },
            { target_user_id: userId, display_name: "NeonFox", avatar_key: "avatar_2", vote_count: 1, percentage: 33 },
          ],
        },
      ];

      const awards = computeRoundSuperlatives(fiveRounds);
      expect(awards.mostPicked?.displayName).toBe("Alex");
      expect(awards.mostPicked?.totalVotes).toBe(10);
      expect(awards.unanimousLegend?.displayName).toBe("Alex");
      expect(awards.plotTwist?.tiedNames).toEqual(["Alex", "NeonFox"]);

      // Include an accidental duplicate round_id to verify CuriosityResultsView deduplicates
      render(
        <CuriosityResultsView
          drop={{
            ...mockDrop,
            round_number: 1,
            total_questions: 5,
            rounds: [...fiveRounds, fiveRounds[4]],
          }}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={vi.fn()}
          onPlayNextRound={vi.fn()}
        />
      );

      expect(screen.getByTestId("results-celebration-hero")).toHaveTextContent(
        "🎉 Round 1 Complete! +15 Coins Earned"
      );
      expect(screen.getByTestId("superlative-most-picked")).toHaveTextContent("Alex");
      expect(screen.getByTestId("superlative-most-picked")).toHaveTextContent("10 votes");
      expect(screen.getByTestId("superlative-unanimous-legend")).toHaveTextContent("Alex (100%)");
      expect(screen.getByTestId("superlative-plot-twist")).toHaveTextContent("Alex & NeonFox");
      expect(screen.getAllByTestId(/^curiosity-round-/)).toHaveLength(5);
    });

    it("selects 5 fresh questions for Round 2 excluding Round 1 question IDs", () => {
      const round1 = selectRegionalDailyQuestions("IN", 5);
      const round1Ids = round1.map((q) => q.id);
      const round2 = selectRegionalDailyQuestions("IN", 5, round1Ids);

      expect(round2).toHaveLength(5);
      for (const q of round2) {
        expect(round1Ids).not.toContain(q.id);
      }
    });

    it("hides 50-coin reveal button when players.length === 2 and shows it when >= 3", () => {
      const { rerender } = render(
        <CuriosityResultsView
          drop={{ ...mockDrop, member_count: 2 }}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={vi.fn()}
        />
      );

      expect(screen.queryByTestId("reveal-voter-button-1")).not.toBeInTheDocument();

      rerender(
        <CuriosityResultsView
          drop={{ ...mockDrop, member_count: 3 }}
          isRevealing={false}
          actionError={null}
          lastRevealedVoter={null}
          onRevealVoter={vi.fn()}
        />
      );

      expect(screen.getByTestId("reveal-voter-button-1")).toBeInTheDocument();
    });
  });

  describe("6. Lobby Minimum 2 Players Gate (VibeCheckSquadView)", () => {
    it("disables Start Game when member_count < 2 and enables when >= 2", () => {
      const mockStartGame = vi.fn().mockResolvedValue({ success: true });
      vi.spyOn(useDailyDropModule, "useDailyDrop").mockReturnValue({
        drop: { ...mockDrop, game_status: "lobby", is_creator: true, member_count: 1 },
        leaderboard: null,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isVoting: false,
        isRevealing: false,
        isNudgingUserId: null,
        isSimulatingDay: false,
        isStartingNextRound: false,
        lastCompletionReward: null,
        lastRevealedVoter: null,
        refreshAll: vi.fn(),
        submitVote: vi.fn(),
        revealVoter: vi.fn(),
        nudgeMember: vi.fn(),
        simulateNewDay: vi.fn(),
        startGame: mockStartGame,
        advanceQuestion: vi.fn(),
        startNextRound: vi.fn(),
        changeRegion: vi.fn(),
        clearFeedback: vi.fn(),
      });

      const { rerender } = render(
        <VibeCheckSquadView
          groupId={groupId}
          user={{ uid: userId, isAnonymous: true }}
          profile={mockProfile}
          isAuthLoading={false}
          initializeGuest={vi.fn()}
          updateProfile={vi.fn()}
        />
      );

      const startBtn1 = screen.getByTestId("lobby-start-game-button");
      expect(startBtn1).toBeDisabled();
      expect(startBtn1).toHaveTextContent("Waiting for at least 2 players (1/2)...");

      const primaryControls = screen.getByTestId("lobby-primary-controls");
      const inviteCard = screen.getByTestId("invite-squad-card");
      expect(
        primaryControls.compareDocumentPosition(inviteCard) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();

      vi.spyOn(useDailyDropModule, "useDailyDrop").mockReturnValue({
        drop: { ...mockDrop, game_status: "lobby", is_creator: true, member_count: 2 },
        leaderboard: null,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isVoting: false,
        isRevealing: false,
        isNudgingUserId: null,
        isSimulatingDay: false,
        isStartingNextRound: false,
        lastCompletionReward: null,
        lastRevealedVoter: null,
        refreshAll: vi.fn(),
        submitVote: vi.fn(),
        revealVoter: vi.fn(),
        nudgeMember: vi.fn(),
        simulateNewDay: vi.fn(),
        startGame: mockStartGame,
        advanceQuestion: vi.fn(),
        startNextRound: vi.fn(),
        changeRegion: vi.fn(),
        clearFeedback: vi.fn(),
      });

      rerender(
        <VibeCheckSquadView
          groupId={groupId}
          user={{ uid: userId, isAnonymous: true }}
          profile={mockProfile}
          isAuthLoading={false}
          initializeGuest={vi.fn()}
          updateProfile={vi.fn()}
        />
      );

      const startBtn2 = screen.getByTestId("lobby-start-game-button");
      expect(startBtn2).toBeEnabled();
      fireEvent.click(startBtn2);
      expect(mockStartGame).toHaveBeenCalledTimes(1);
    });
  });

  describe("5. SquadLeaderboardTab (Weekly MVP & Send Nudge)", () => {
    it("displays Weekly MVP badge and triggers nudgeMember on unvoted friend", async () => {
      const mockNudge = vi.fn().mockResolvedValue({ success: true });
      const leaderboard: GetSquadLeaderboardResult = {
        group_id: groupId,
        entries: [
          {
            user_id: userId,
            display_name: "NeonFox",
            avatar_key: "avatar_2",
            is_current_user: true,
            weekly_votes_received: 5,
            current_streak: 4,
            longest_streak: 7,
            is_weekly_mvp: true,
            has_completed_today: true,
            can_nudge: false,
            nudged_today: false,
          },
          {
            user_id: friendId,
            display_name: "Alex",
            avatar_key: "avatar_1",
            is_current_user: false,
            weekly_votes_received: 2,
            current_streak: 1,
            longest_streak: 2,
            is_weekly_mvp: false,
            has_completed_today: false,
            can_nudge: true,
            nudged_today: false,
          },
        ],
      };

      render(
        <SquadLeaderboardTab
          leaderboard={leaderboard}
          isNudgingUserId={null}
          onNudgeMember={mockNudge}
        />
      );

      expect(screen.getByTestId("weekly-mvp-badge")).toHaveTextContent("MVP");
      fireEvent.click(screen.getByTestId(`nudge-button-${friendId}`));

      await waitFor(() => {
        expect(mockNudge).toHaveBeenCalledWith(friendId);
      });
    });
  });

  describe("7. UI Cleanup (Compact Playing Header, Waiting-for-Player & Clean Home)", () => {
    it("renders compact sticky header during active gameplay in VibeCheckSquadView", () => {
      vi.spyOn(useDailyDropModule, "useDailyDrop").mockReturnValue({
        drop: { ...mockDrop, game_status: "playing", is_creator: true, member_count: 2 },
        leaderboard: null,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isVoting: false,
        isRevealing: false,
        isNudgingUserId: null,
        isSimulatingDay: false,
        isStartingNextRound: false,
        lastCompletionReward: null,
        lastRevealedVoter: null,
        refreshAll: vi.fn(),
        submitVote: vi.fn(),
        revealVoter: vi.fn(),
        nudgeMember: vi.fn(),
        simulateNewDay: vi.fn(),
        startGame: vi.fn(),
        advanceQuestion: vi.fn(),
        startNextRound: vi.fn(),
        changeRegion: vi.fn(),
        clearFeedback: vi.fn(),
      });

      render(
        <VibeCheckSquadView
          groupId={groupId}
          user={{ uid: userId, isAnonymous: true }}
          profile={{ ...mockProfile, total_points: 250 }}
          isAuthLoading={false}
          initializeGuest={vi.fn()}
          updateProfile={vi.fn()}
        />
      );

      const compactHeader = screen.getByTestId("playing-compact-header");
      expect(compactHeader).toHaveTextContent(`Room: ${mockDrop.group_name}`);
      expect(compactHeader).toHaveTextContent(`Code: ${mockDrop.invite_code}`);
      expect(compactHeader).toHaveTextContent("⭐ 250 pts");
      expect(compactHeader).toHaveTextContent(`🪙 ${mockDrop.my_coins}`);
    });

    it("displays named Waiting for [Player] banner before and after 15s timer expiry", async () => {
      vi.useFakeTimers();
      try {
        const t0 = 1_700_000_000_000;
        vi.setSystemTime(t0);

        const waitingDrop: GetOrCreateDailyDropResult = {
          ...mockDrop,
          game_status: "playing",
          current_question_index: 0,
          question_started_at: t0,
          question_revealed: false,
          active_member_ids: [userId, friendId],
          member_count: 2,
          rounds: [
            {
              ...mockDrop.rounds[0],
              round_id: "w-1",
              has_voted: true,
              my_vote_target_id: friendId,
              voted_count: 1,
              pending_voter_names: ["Mes"],
              results: null,
            },
            { ...mockDrop.rounds[1], round_id: "w-2" },
            { ...mockDrop.rounds[2], round_id: "w-3" },
          ],
        };

        render(
          <DailyDropFlow
            drop={waitingDrop}
            isVoting={false}
            actionError={null}
            lastCompletionReward={null}
            onSubmitVote={vi.fn()}
            onViewResults={vi.fn()}
            onAdvanceQuestion={vi.fn()}
            onQuestionTimeout={vi.fn().mockResolvedValue({ penaltyApplied: false, coinsDeducted: 0 })}
          />
        );

        expect(screen.getByTestId("waiting-for-votes-banner")).toHaveTextContent(
          "⏳ Waiting for Mes to lock in their vote..."
        );

        await act(async () => {
          vi.advanceTimersByTime(15_250);
        });

        expect(screen.getByTestId("waiting-for-votes-banner")).toHaveTextContent(
          "⏰ Time's up! -10 coins applied to late voters — Waiting for Mes to vote..."
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it("shows Waiting-for-Player pill consistently for guest players after voting", () => {
      const guestWaitingDrop: GetOrCreateDailyDropResult = {
        ...mockDrop,
        game_status: "playing",
        is_creator: false,
        current_question_index: 0,
        question_revealed: false,
        active_member_ids: [userId, friendId],
        member_count: 2,
        rounds: [
          {
            ...mockDrop.rounds[0],
            round_id: "g-1",
            has_voted: true,
            my_vote_target_id: friendId,
            voted_count: 1,
            pending_voter_names: ["MES"],
            results: null,
          },
          { ...mockDrop.rounds[1], round_id: "g-2" },
          { ...mockDrop.rounds[2], round_id: "g-3" },
        ],
      };

      render(
        <DailyDropFlow
          drop={guestWaitingDrop}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          onSubmitVote={vi.fn()}
          onViewResults={vi.fn()}
          onAdvanceQuestion={vi.fn()}
        />
      );

      expect(screen.getByTestId("waiting-for-votes-banner")).toHaveTextContent(
        "⏳ Waiting for MES to lock in their vote..."
      );
    });
  });

  describe("8. Loading UX (LoadingScreen & Skeletons)", () => {
    it("renders LoadingScreen while Firebase Auth / profile state is resolving", () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: null,
        profile: null,
        isLoading: true,
        error: null,
        isReady: false,
        refreshProfile: vi.fn(),
        initializeGuest: vi.fn(),
        updateProfile: vi.fn(),
      });
      vi.spyOn(useSquadsListModule, "useSquadsList").mockReturnValue({
        squads: [],
        isLoading: false,
        error: null,
        refreshSquads: vi.fn(),
      });

      render(<VibeCheckHomeSection />);

      const loading = screen.getByTestId("vibecheck-loading-screen");
      expect(loading).toBeInTheDocument();
      expect(loading).toHaveTextContent("Warming up your party room...");
      expect(loading).toHaveTextContent("Syncing your rooms...");
    });

    it("renders shimmering skeleton cards in SquadsDashboard while recent rooms are fetching", () => {
      render(
        <SquadsDashboard
          squads={[]}
          isLoading={true}
          onCreateSquadClick={vi.fn()}
        />
      );

      const skeleton = screen.getByTestId("recent-rooms-skeleton");
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveTextContent("Loading your recent rooms...");
    });

    it("renders Entering room... skeleton in RoomLobbyView while room data is hydrating", () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { uid: userId, isAnonymous: true },
        profile: mockProfile,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: vi.fn(),
        initializeGuest: vi.fn(),
        updateProfile: vi.fn(),
      });
      vi.spyOn(useRoomLobbyModule, "useRoomLobby").mockReturnValue({
        status: "loading",
        realtimeStatus: "connecting",
        group: null,
        members: [],
        isCreator: false,
        isLoading: true,
        isRefreshing: false,
        error: null,
        refreshLobby: vi.fn(),
        leaveRoom: vi.fn(),
        isLeaving: false,
        leaveError: null,
        rotateToken: vi.fn(),
        isRotatingToken: false,
        rotateError: null,
      });

      render(<RoomLobbyView groupId={groupId} />);

      const lobbySkeleton = screen.getByTestId("entering-room-skeleton");
      expect(lobbySkeleton).toBeInTheDocument();
      expect(lobbySkeleton).toHaveTextContent("Entering room...");
    });
  });
});

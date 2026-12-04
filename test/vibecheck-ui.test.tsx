import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ProfileStatsBar } from "@/components/vibecheck/ProfileStatsBar";
import { SquadsDashboard, buildWhatsAppShareUrl } from "@/components/vibecheck/SquadsDashboard";
import { DailyDropFlow } from "@/components/vibecheck/DailyDropFlow";
import { CuriosityResultsView } from "@/components/vibecheck/CuriosityResultsView";
import { SquadLeaderboardTab } from "@/components/vibecheck/SquadLeaderboardTab";
import type { Profile } from "@/lib/hooks/useProfile";
import type {
  GetOrCreateDailyDropResult,
  GetSquadLeaderboardResult,
} from "@/lib/supabase/types";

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

  describe("1. ProfileStatsBar & Simulate New Day Toggle", () => {
    it("displays live coin balance, streak pill, and triggers simulateNewDay", async () => {
      const mockSim = vi.fn().mockResolvedValue({ success: true });

      render(
        <ProfileStatsBar
          profile={mockProfile}
          initializeGuest={vi.fn()}
          updateProfile={vi.fn()}
          onSimulateNewDay={mockSim}
        />
      );

      expect(screen.getByTestId("coin-balance-pill")).toHaveTextContent("115");
      expect(screen.getByTestId("streak-pill")).toHaveTextContent("4d");

      fireEvent.click(screen.getByTestId("profile-settings-button"));
      expect(screen.getByTestId("profile-settings-modal")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("simulate-new-day-button"));
      await waitFor(() => {
        expect(mockSim).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("2. SquadsDashboard & WhatsApp Deep-Link", () => {
    it("renders squad status badges, 5-char code, WhatsApp link, and Join via Code form", () => {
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

      expect(screen.getByText("Midnight Crew")).toBeInTheDocument();
      expect(screen.getByText("K7M9P")).toBeInTheDocument();
      expect(screen.getByText("New drop")).toBeInTheDocument();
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

    it("renders Solo Demo Drop banner when squad has < 2 members", () => {
      render(
        <DailyDropFlow
          drop={{ ...mockDrop, is_solo_demo: true, total_questions: 1, rounds: [mockDrop.rounds[0]] }}
          isVoting={false}
          actionError={null}
          lastCompletionReward={null}
          onSubmitVote={vi.fn()}
          onViewResults={vi.fn()}
        />
      );

      expect(screen.getByTestId("solo-demo-banner")).toBeInTheDocument();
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
});

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FinalResultsCard } from "@/components/game/FinalResultsCard";
import { RoomLobbyView } from "@/components/RoomLobbyView";
import * as useProfileModule from "@/lib/hooks/useProfile";
import * as useGameRoundModule from "@/lib/hooks/useGameRound";
import * as useRoomLobbyModule from "@/lib/hooks/useRoomLobby";
import type { GameFinalResults } from "@/lib/supabase/types";

vi.mock("@/lib/supabase/client");
vi.mock("@/lib/hooks/useProfile");
vi.mock("@/lib/hooks/useGameRound");
vi.mock("@/lib/hooks/useRoomLobby");

const mockRouterPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockRouterPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
}));

describe("FriendLoop Milestone 5F: Game Lifecycle, Question Pool Exhaustion & Final Results UI", () => {
  const hostUserId = "11111111-1111-1111-1111-111111111111";
  const playerTwoId = "22222222-2222-2222-2222-222222222222";
  const playerThreeId = "33333333-3333-3333-3333-333333333333";
  const validGroupId = "44444444-4444-4444-4444-444444444444";

  const mockFinalResultsPoolExhausted: GameFinalResults = {
    game_id: "game-111",
    status: "completed",
    reason: "pool_exhausted",
    total_rounds: 3,
    completed_rounds: [
      {
        round_id: "round-1",
        round_number: 1,
        category: "everyday",
        revealed_at: "2026-10-23T10:00:00Z",
        vote_count: 3,
        question: {
          id: "q-1",
          prompt: "Who is most likely to lose their phone while holding it?",
          category: "everyday",
          tone: "playful",
        },
        results: [
          {
            target_user_id: playerTwoId,
            display_name: "Alex",
            avatar_key: "avatar_2",
            vote_count: 2,
            voters: [
              { voter_id: hostUserId, display_name: "HostPlayer", avatar_key: "avatar_1" },
              { voter_id: playerThreeId, display_name: "Sam", avatar_key: "avatar_3" },
            ],
          },
          {
            target_user_id: hostUserId,
            display_name: "HostPlayer",
            avatar_key: "avatar_1",
            vote_count: 1,
            voters: [
              { voter_id: playerTwoId, display_name: "Alex", avatar_key: "avatar_2" },
            ],
          },
        ],
        winners: [
          {
            target_user_id: playerTwoId,
            display_name: "Alex",
            avatar_key: "avatar_2",
            vote_count: 2,
          },
        ],
      },
      {
        round_id: "round-2",
        round_number: 2,
        category: "food",
        revealed_at: "2026-10-23T10:05:00Z",
        vote_count: 3,
        question: {
          id: "q-2",
          prompt: "Who is most likely to eat pizza for breakfast?",
          category: "food",
          tone: "lighthearted",
        },
        results: [
          {
            target_user_id: playerTwoId,
            display_name: "Alex",
            avatar_key: "avatar_2",
            vote_count: 3,
            voters: [
              { voter_id: hostUserId, display_name: "HostPlayer", avatar_key: "avatar_1" },
              { voter_id: playerTwoId, display_name: "Alex", avatar_key: "avatar_2" },
              { voter_id: playerThreeId, display_name: "Sam", avatar_key: "avatar_3" },
            ],
          },
        ],
        winners: [
          {
            target_user_id: playerTwoId,
            display_name: "Alex",
            avatar_key: "avatar_2",
            vote_count: 3,
          },
        ],
      },
    ],
    overall_summary: {
      total_questions_played: 2,
      top_winners: [
        {
          user_id: playerTwoId,
          display_name: "Alex",
          avatar_key: "avatar_2",
          rounds_won: 2,
        },
        {
          user_id: hostUserId,
          display_name: "HostPlayer",
          avatar_key: "avatar_1",
          rounds_won: 0,
        },
      ],
    },
  };

  const mockFinalResultsTied: GameFinalResults = {
    ...mockFinalResultsPoolExhausted,
    reason: "host_ended",
    status: "abandoned",
    overall_summary: {
      total_questions_played: 2,
      top_winners: [
        {
          user_id: playerTwoId,
          display_name: "Alex",
          avatar_key: "avatar_2",
          rounds_won: 1,
        },
        {
          user_id: playerThreeId,
          display_name: "Sam",
          avatar_key: "avatar_3",
          rounds_won: 1,
        },
      ],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. FinalResultsCard Component", () => {
    it("renders Game Complete banner and reason when pool is exhausted", () => {
      render(
        <FinalResultsCard
          finalResults={mockFinalResultsPoolExhausted}
          isCreator={true}
          isStartingRound={false}
          actionError={null}
          onStartNewGame={vi.fn()}
        />
      );

      expect(screen.getByTestId("final-results-card")).toBeInTheDocument();
      expect(screen.getByText("Game Complete!")).toBeInTheDocument();
      expect(screen.getByText(/All available dilemmas in the library have been played/)).toBeInTheDocument();
      expect(screen.getByText("3 Rounds Played")).toBeInTheDocument();
    });

    it("renders Game Over banner and reason when ended early by host", () => {
      render(
        <FinalResultsCard
          finalResults={mockFinalResultsTied}
          isCreator={true}
          isStartingRound={false}
          actionError={null}
          onStartNewGame={vi.fn()}
        />
      );

      expect(screen.getByText("Game Over")).toBeInTheDocument();
      expect(screen.getByText(/The host concluded the game session/)).toBeInTheDocument();
    });

    it("renders single game champion banner correctly", () => {
      render(
        <FinalResultsCard
          finalResults={mockFinalResultsPoolExhausted}
          isCreator={true}
          isStartingRound={false}
          actionError={null}
          onStartNewGame={vi.fn()}
        />
      );

      expect(screen.getByText("Overall Game Champion")).toBeInTheDocument();
      const championCard = screen.getByTestId("final-champion-card");
      expect(championCard).toHaveTextContent("Alex");
      expect(championCard).toHaveTextContent("Voted Most Likely in 2 rounds");
    });

    it("renders tied champions when multiple players share the top score", () => {
      render(
        <FinalResultsCard
          finalResults={mockFinalResultsTied}
          isCreator={true}
          isStartingRound={false}
          actionError={null}
          onStartNewGame={vi.fn()}
        />
      );

      expect(screen.getByText("Tied Overall Champions")).toBeInTheDocument();
      const championCards = screen.getAllByTestId("final-champion-card");
      expect(championCards).toHaveLength(2);
      expect(championCards[0]).toHaveTextContent("Alex");
      expect(championCards[1]).toHaveTextContent("Sam");
    });

    it("toggles dilemma history accordion to reveal individual voters", () => {
      render(
        <FinalResultsCard
          finalResults={mockFinalResultsPoolExhausted}
          isCreator={true}
          isStartingRound={false}
          actionError={null}
          onStartNewGame={vi.fn()}
        />
      );

      // Initially voter breakdown is collapsed
      expect(screen.queryByTestId("round-voters-breakdown")).not.toBeInTheDocument();

      // Click to expand round 1
      const expandBtn = screen.getByTestId("expand-round-round-1");
      fireEvent.click(expandBtn);

      expect(screen.getByTestId("round-voters-breakdown")).toBeInTheDocument();
      expect(screen.getByText(/Voted by: HostPlayer, Sam/)).toBeInTheDocument();

      // Click again to collapse
      fireEvent.click(expandBtn);
      expect(screen.queryByTestId("round-voters-breakdown")).not.toBeInTheDocument();
    });

    it("allows host to select category and start a new game", async () => {
      const handleStartNewGame = vi.fn().mockResolvedValue({ success: true });

      render(
        <FinalResultsCard
          finalResults={mockFinalResultsPoolExhausted}
          isCreator={true}
          isStartingRound={false}
          actionError={null}
          onStartNewGame={handleStartNewGame}
        />
      );

      expect(screen.getByText("Start Another Game")).toBeInTheDocument();
      const startBtn = screen.getByTestId("start-new-game-button");
      expect(startBtn).toBeInTheDocument();

      // Select food category
      const select = screen.getByRole("combobox");
      fireEvent.change(select, { target: { value: "food" } });

      fireEvent.click(startBtn);
      expect(handleStartNewGame).toHaveBeenCalledWith("food");
    });

    it("shows waiting state for non-host members on final results screen", () => {
      render(
        <FinalResultsCard
          finalResults={mockFinalResultsPoolExhausted}
          isCreator={false}
          isStartingRound={false}
          actionError={null}
          onStartNewGame={vi.fn()}
        />
      );

      expect(screen.queryByTestId("start-new-game-button")).not.toBeInTheDocument();
      expect(
        screen.getByText("Waiting for the room host to start a new game session...")
      ).toBeInTheDocument();
    });
  });

  describe("2. Host End Game Flow & Modal Confirmation in RoomLobbyView", () => {
    const defaultProfile = {
      user: { id: hostUserId, email: "host@example.com" },
      profile: { id: hostUserId, display_name: "HostPlayer", avatar_key: "avatar_1" },
      isLoading: false,
      initializeGuest: vi.fn(),
      updateProfile: vi.fn(),
      refreshProfile: vi.fn(),
    };

    const defaultRoomLobby = {
      status: "active",
      realtimeStatus: "connected",
      group: {
        id: validGroupId,
        name: "Weekend Crew",
        invite_token: "INVITE123456",
        status: "active",
        created_by: hostUserId,
      },
      members: [
        {
          user_id: hostUserId,
          display_name: "HostPlayer",
          avatar_key: "avatar_1",
          role: "creator",
          joined_at: "2026-10-23T00:00:00Z",
          is_current_user: true,
        },
        {
          user_id: playerTwoId,
          display_name: "Alex",
          avatar_key: "avatar_2",
          role: "member",
          joined_at: "2026-10-23T00:01:00Z",
          is_current_user: false,
        },
      ],
      isCreator: true,
      isLoading: false,
      isRefreshing: false,
      error: null,
      refreshLobby: vi.fn(),
      rotateToken: vi.fn(),
      isRotatingToken: false,
      rotateError: null,
      leaveRoom: vi.fn(),
      isLeaving: false,
      leaveError: null,
    };

    it("renders End Game button for host during active voting round", () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue(
        defaultProfile as unknown as useProfileModule.UseProfileReturn
      );
      vi.spyOn(useRoomLobbyModule, "useRoomLobby").mockReturnValue(
        defaultRoomLobby as unknown as useRoomLobbyModule.UseRoomLobbyReturn
      );
      vi.spyOn(useGameRoundModule, "useGameRound").mockReturnValue({
        hasActiveGame: true,
        gameId: "game-1",
        isCreator: true,
        round: {
          id: "round-1",
          round_number: 1,
          category: "everyday",
          status: "voting",
          vote_count: 1,
          started_at: "2026-10-23T10:00:00Z",
          revealed_at: null,
          completed_at: null,
          question: {
            id: "q-1",
            prompt: "Who is most likely to win?",
            category: "everyday",
            tone: "playful",
          },
          participants: [],
          my_vote_target_id: null,
          results: null,
          winners: [],
        },
        roundStatus: "voting",
        question: {
          id: "q-1",
          prompt: "Who is most likely to win?",
          category: "everyday",
          tone: "playful",
        },
        participants: [],
        myVoteTargetId: null,
        hasVoted: false,
        results: null,
        winners: [],
        voteCount: 1,
        totalEligibleVoters: 2,
        isVotingComplete: false,
        unvotedCount: 1,
        finalResults: null,
        isGameOver: false,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        isEndingGame: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: vi.fn(),
        endGame: vi.fn(),
        clearActionError: vi.fn(),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      expect(screen.getByTestId("end-game-button")).toBeInTheDocument();
      expect(screen.getByTestId("reveal-results-button")).toBeInTheDocument();
    });

    it("opens confirmation modal when host clicks End Game button and cancels cleanly", () => {
      const mockClearError = vi.fn();
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue(
        defaultProfile as unknown as useProfileModule.UseProfileReturn
      );
      vi.spyOn(useRoomLobbyModule, "useRoomLobby").mockReturnValue(
        defaultRoomLobby as unknown as useRoomLobbyModule.UseRoomLobbyReturn
      );
      vi.spyOn(useGameRoundModule, "useGameRound").mockReturnValue({
        hasActiveGame: true,
        gameId: "game-1",
        isCreator: true,
        round: {
          id: "round-1",
          round_number: 1,
          category: "everyday",
          status: "voting",
          vote_count: 1,
          started_at: "2026-10-23T10:00:00Z",
          revealed_at: null,
          completed_at: null,
          question: {
            id: "q-1",
            prompt: "Who is most likely to win?",
            category: "everyday",
            tone: "playful",
          },
          participants: [],
          my_vote_target_id: null,
          results: null,
          winners: [],
        },
        roundStatus: "voting",
        question: {
          id: "q-1",
          prompt: "Who is most likely to win?",
          category: "everyday",
          tone: "playful",
        },
        participants: [],
        myVoteTargetId: null,
        hasVoted: false,
        results: null,
        winners: [],
        voteCount: 1,
        totalEligibleVoters: 2,
        isVotingComplete: false,
        unvotedCount: 1,
        finalResults: null,
        isGameOver: false,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        isEndingGame: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: vi.fn(),
        endGame: vi.fn(),
        clearActionError: mockClearError,
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      expect(screen.queryByTestId("end-game-modal")).not.toBeInTheDocument();

      // Click End Game
      fireEvent.click(screen.getByTestId("end-game-button"));

      expect(screen.getByTestId("end-game-modal")).toBeInTheDocument();
      expect(screen.getByText("End Game Session?")).toBeInTheDocument();
      expect(screen.getByText(/Ending now will cancel the current round in voting without revealing individual votes/)).toBeInTheDocument();

      // Click Cancel
      fireEvent.click(screen.getByTestId("cancel-end-game-button"));
      expect(screen.queryByTestId("end-game-modal")).not.toBeInTheDocument();
      expect(mockClearError).toHaveBeenCalled();
    });

    it("confirms and calls endGame when host clicks Yes, End Game", async () => {
      const mockEndGame = vi.fn().mockResolvedValue({ success: true });
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue(
        defaultProfile as unknown as useProfileModule.UseProfileReturn
      );
      vi.spyOn(useRoomLobbyModule, "useRoomLobby").mockReturnValue(
        defaultRoomLobby as unknown as useRoomLobbyModule.UseRoomLobbyReturn
      );
      vi.spyOn(useGameRoundModule, "useGameRound").mockReturnValue({
        hasActiveGame: true,
        gameId: "game-1",
        isCreator: true,
        round: {
          id: "round-1",
          round_number: 1,
          category: "everyday",
          status: "voting",
          vote_count: 1,
          started_at: "2026-10-23T10:00:00Z",
          revealed_at: null,
          completed_at: null,
          question: {
            id: "q-1",
            prompt: "Who is most likely to win?",
            category: "everyday",
            tone: "playful",
          },
          participants: [],
          my_vote_target_id: null,
          results: null,
          winners: [],
        },
        roundStatus: "voting",
        question: {
          id: "q-1",
          prompt: "Who is most likely to win?",
          category: "everyday",
          tone: "playful",
        },
        participants: [],
        myVoteTargetId: null,
        hasVoted: false,
        results: null,
        winners: [],
        voteCount: 1,
        totalEligibleVoters: 2,
        isVotingComplete: false,
        unvotedCount: 1,
        finalResults: null,
        isGameOver: false,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        isEndingGame: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: vi.fn(),
        endGame: mockEndGame,
        clearActionError: vi.fn(),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      fireEvent.click(screen.getByTestId("end-game-button"));
      expect(screen.getByTestId("end-game-modal")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("confirm-end-game-button"));
      expect(mockEndGame).toHaveBeenCalled();

      await waitFor(() => {
        expect(screen.queryByTestId("end-game-modal")).not.toBeInTheDocument();
      });
    });

    it("renders FinalResultsCard when isGameOver is true and finalResults are present", () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue(
        defaultProfile as unknown as useProfileModule.UseProfileReturn
      );
      vi.spyOn(useRoomLobbyModule, "useRoomLobby").mockReturnValue(
        defaultRoomLobby as unknown as useRoomLobbyModule.UseRoomLobbyReturn
      );
      vi.spyOn(useGameRoundModule, "useGameRound").mockReturnValue({
        hasActiveGame: false,
        gameId: "game-1",
        isCreator: true,
        round: null,
        roundStatus: "completed",
        question: null,
        participants: [],
        myVoteTargetId: null,
        hasVoted: false,
        results: null,
        winners: [],
        voteCount: 0,
        totalEligibleVoters: 2,
        isVotingComplete: false,
        unvotedCount: 0,
        finalResults: mockFinalResultsPoolExhausted,
        isGameOver: true,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        isEndingGame: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: vi.fn(),
        endGame: vi.fn(),
        clearActionError: vi.fn(),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      expect(screen.getByTestId("final-results-card")).toBeInTheDocument();
      expect(screen.getByText("Game Complete!")).toBeInTheDocument();
      expect(screen.getByTestId("start-new-game-button")).toBeInTheDocument();
    });
  });
});

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StartGameCard } from "@/components/game/StartGameCard";
import { DilemmaQuestionCard } from "@/components/game/DilemmaQuestionCard";
import { VoteProgressBar } from "@/components/game/VoteProgressBar";
import { PlayerVotingGrid } from "@/components/game/PlayerVotingGrid";
import { RoundResultsCard } from "@/components/game/RoundResultsCard";
import { RoomLobbyView } from "@/components/RoomLobbyView";
import * as useProfileModule from "@/lib/hooks/useProfile";
import * as useGameRoundModule from "@/lib/hooks/useGameRound";
import { createClient } from "@/lib/supabase/client";
import type {
  GameParticipantState,
  RoundVoteTally,
  RoundWinner,
} from "@/lib/supabase/types";

vi.mock("@/lib/supabase/client");
vi.mock("@/lib/hooks/useProfile");
vi.mock("@/lib/hooks/useGameRound");

const mockRouterPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockRouterPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
}));

describe("Most Likely To Gameplay UI Components & Integration (Milestone 5C)", () => {
  const hostUserId = "11111111-1111-1111-1111-111111111111";
  const playerTwoId = "22222222-2222-2222-2222-222222222222";
  const playerThreeId = "33333333-3333-3333-3333-333333333333";
  const validGroupId = "44444444-4444-4444-4444-444444444444";

  const mockParticipants: GameParticipantState[] = [
    {
      user_id: hostUserId,
      display_name: "HostPlayer",
      avatar_key: "avatar_1",
      role: "creator",
      is_current_user: true,
      has_voted: false,
    },
    {
      user_id: playerTwoId,
      display_name: "Alex",
      avatar_key: "avatar_2",
      role: "member",
      is_current_user: false,
      has_voted: true,
    },
    {
      user_id: playerThreeId,
      display_name: "Sam",
      avatar_key: "avatar_3",
      role: "member",
      is_current_user: false,
      has_voted: false,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. StartGameCard Component", () => {
    it("renders start controls for the room creator with category selector", () => {
      const handleStart = vi.fn().mockResolvedValue({ success: true });

      render(
        <StartGameCard
          isCreator={true}
          eligiblePlayerCount={3}
          isStartingRound={false}
          actionError={null}
          onStartRound={handleStart}
        />
      );

      expect(screen.getByTestId("start-game-card")).toBeInTheDocument();
      expect(screen.getByText("Start a Game Round")).toBeInTheDocument();
      expect(screen.getByTestId("start-game-button")).toBeInTheDocument();

      // Check category selector pills
      expect(screen.getByTestId("category-pill-all")).toBeInTheDocument();
      expect(screen.getByTestId("category-pill-food")).toBeInTheDocument();
      expect(screen.getByTestId("category-pill-travel")).toBeInTheDocument();
    });

    it("hides start controls completely for non-creator members", () => {
      render(
        <StartGameCard
          isCreator={false}
          eligiblePlayerCount={3}
          isStartingRound={false}
          actionError={null}
          onStartRound={vi.fn()}
        />
      );

      expect(screen.queryByTestId("start-game-card")).not.toBeInTheDocument();
    });

    it("disables starting when fewer than 2 players are in the room", () => {
      const handleStart = vi.fn();

      render(
        <StartGameCard
          isCreator={true}
          eligiblePlayerCount={1}
          isStartingRound={false}
          actionError={null}
          onStartRound={handleStart}
        />
      );

      expect(screen.getByTestId("min-players-warning")).toBeInTheDocument();
      expect(screen.getByTestId("min-players-warning")).toHaveTextContent(/at least 2 players are required/i);
      expect(screen.queryByTestId("start-game-button")).not.toBeInTheDocument();
    });

    it("allows selecting a category and invokes onStartRound with chosen category", () => {
      const handleStart = vi.fn().mockResolvedValue({ success: true });

      render(
        <StartGameCard
          isCreator={true}
          eligiblePlayerCount={2}
          isStartingRound={false}
          actionError={null}
          onStartRound={handleStart}
        />
      );

      // Select Food category
      fireEvent.click(screen.getByTestId("category-pill-food"));
      fireEvent.click(screen.getByTestId("start-game-button"));

      expect(handleStart).toHaveBeenCalledWith("food");
    });

    it("displays actionable error banner and spinner while starting", () => {
      render(
        <StartGameCard
          isCreator={true}
          eligiblePlayerCount={2}
          isStartingRound={true}
          actionError="Failed to pick question"
          onStartRound={vi.fn()}
        />
      );

      expect(screen.getByTestId("start-game-error")).toHaveTextContent("Failed to pick question");
      expect(screen.getByText("Starting Round...")).toBeInTheDocument();
    });
  });

  describe("2. DilemmaQuestionCard Component", () => {
    it("displays prompt, category badge, and round number cleanly", () => {
      render(
        <DilemmaQuestionCard
          prompt="Who is most likely to pack three suitcases for a weekend trip?"
          category="travel"
          roundNumber={2}
          tone="playful"
        />
      );

      expect(screen.getByTestId("dilemma-card")).toBeInTheDocument();
      expect(screen.getByTestId("dilemma-prompt")).toHaveTextContent(
        "Who is most likely to pack three suitcases for a weekend trip?"
      );
      expect(screen.getByTestId("round-number-badge")).toHaveTextContent("Round 2");
      expect(screen.getByTestId("category-badge")).toHaveTextContent("Travel & Adventure");
      expect(screen.getByText("playful")).toBeInTheDocument();
    });
  });

  describe("3. VoteProgressBar Component", () => {
    it("renders vote progress count and percentage accurately", () => {
      render(<VoteProgressBar voteCount={2} totalEligibleVoters={3} />);

      expect(screen.getByTestId("vote-count-label")).toHaveTextContent("2 of 3 votes (67%)");
      expect(screen.getByText("Voting in progress...")).toBeInTheDocument();
      expect(screen.getByTestId("vote-progress-fill")).toHaveStyle({ width: "67%" });
    });

    it("displays completion message when all votes are in", () => {
      render(<VoteProgressBar voteCount={3} totalEligibleVoters={3} />);

      expect(screen.getByText("All votes are locked in!")).toBeInTheDocument();
      expect(screen.getByTestId("vote-count-label")).toHaveTextContent("3 of 3 votes (100%)");
    });

    it("handles zero total voters safely without crashing", () => {
      render(<VoteProgressBar voteCount={0} totalEligibleVoters={0} />);

      expect(screen.getByTestId("vote-count-label")).toHaveTextContent("0 of 0 votes (0%)");
    });
  });

  describe("4. PlayerVotingGrid Component", () => {
    it("renders all eligible participants with display names and avatars", () => {
      render(
        <PlayerVotingGrid
          participants={mockParticipants}
          myVoteTargetId={null}
          hasVoted={false}
          isSubmittingVote={false}
          actionError={null}
          onSubmitVote={vi.fn()}
        />
      );

      expect(screen.getByTestId("player-voting-grid")).toBeInTheDocument();
      expect(screen.getByText("HostPlayer")).toBeInTheDocument();
      expect(screen.getByText("Alex")).toBeInTheDocument();
      expect(screen.getByText("Sam")).toBeInTheDocument();
      expect(screen.getByText("(You)")).toBeInTheDocument();
    });

    it("allows selecting a player and submits vote on confirmation", async () => {
      const handleSubmit = vi.fn().mockResolvedValue({ success: true });

      render(
        <PlayerVotingGrid
          participants={mockParticipants}
          myVoteTargetId={null}
          hasVoted={false}
          isSubmittingVote={false}
          actionError={null}
          onSubmitVote={handleSubmit}
        />
      );

      // Select Alex
      fireEvent.click(screen.getByTestId(`candidate-card-${playerTwoId}`));

      // Confirm button is now active
      const confirmBtn = screen.getByTestId("confirm-vote-button");
      expect(confirmBtn).toHaveTextContent("Lock in Vote for Alex");

      fireEvent.click(confirmBtn);

      expect(handleSubmit).toHaveBeenCalledWith(playerTwoId);
    });

    it("locks in the user's vote and disables further selection when hasVoted is true", () => {
      render(
        <PlayerVotingGrid
          participants={mockParticipants}
          myVoteTargetId={playerTwoId}
          hasVoted={true}
          isSubmittingVote={false}
          actionError={null}
          onSubmitVote={vi.fn()}
        />
      );

      expect(screen.getByTestId("vote-locked-badge")).toBeInTheDocument();
      expect(screen.getByTestId("locked-vote-indicator")).toHaveTextContent("Your Pick");
      expect(screen.queryByTestId("confirm-vote-button")).not.toBeInTheDocument();

      // Ensure candidate buttons are disabled
      const alexCard = screen.getByTestId(`candidate-card-${playerTwoId}`);
      expect(alexCard).toBeDisabled();
    });

    it("never reveals anyone else's vote target", () => {
      // Alex has voted, but Sam has not.
      render(
        <PlayerVotingGrid
          participants={mockParticipants}
          myVoteTargetId={null}
          hasVoted={false}
          isSubmittingVote={false}
          actionError={null}
          onSubmitVote={vi.fn()}
        />
      );

      // There must be NO indication on Alex or Sam's card showing who voted for whom
      expect(screen.queryByText(/voted for/i)).not.toBeInTheDocument();
    });

    it("displays error message if vote submission fails", () => {
      render(
        <PlayerVotingGrid
          participants={mockParticipants}
          myVoteTargetId={null}
          hasVoted={false}
          isSubmittingVote={false}
          actionError="Round is closed for voting"
          onSubmitVote={vi.fn()}
        />
      );

      expect(screen.getByTestId("vote-submission-error")).toHaveTextContent(
        "Round is closed for voting"
      );
    });
  });

  describe("5. RoundResultsCard Component", () => {
    const singleWinnerResults: RoundVoteTally[] = [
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
    ];

    const singleWinner: RoundWinner[] = [
      {
        target_user_id: playerTwoId,
        display_name: "Alex",
        avatar_key: "avatar_2",
        vote_count: 2,
      },
    ];

    it("displays single crowned winner, vote breakdown, and voter chips", () => {
      render(
        <RoundResultsCard
          isCreator={true}
          results={singleWinnerResults}
          winners={singleWinner}
          totalVotes={3}
          isStartingRound={false}
          actionError={null}
          onNextRound={vi.fn()}
        />
      );

      expect(screen.getByTestId("round-results-card")).toBeInTheDocument();
      expect(screen.getByTestId("winners-spotlight")).toHaveTextContent("Most Likely Winner!");
      expect(screen.getByTestId(`winner-item-${playerTwoId}`)).toHaveTextContent("Alex");

      // Tallies and percentages
      expect(screen.getByTestId(`tally-row-${playerTwoId}`)).toHaveTextContent("Alex");
      expect(screen.getByTestId(`tally-row-${playerTwoId}`)).toHaveTextContent("2 (67%)");
      expect(screen.getByTestId(`tally-row-${hostUserId}`)).toHaveTextContent("1 (33%)");

      // Voter attribution chips
      expect(screen.getAllByText("Voted by:").length).toBeGreaterThan(0);
    });

    it("handles tied winners gracefully and spotlights both", () => {
      const tiedWinners: RoundWinner[] = [
        { target_user_id: hostUserId, display_name: "HostPlayer", avatar_key: "avatar_1", vote_count: 2 },
        { target_user_id: playerTwoId, display_name: "Alex", avatar_key: "avatar_2", vote_count: 2 },
      ];

      render(
        <RoundResultsCard
          isCreator={true}
          results={[]}
          winners={tiedWinners}
          totalVotes={4}
          isStartingRound={false}
          actionError={null}
          onNextRound={vi.fn()}
        />
      );

      expect(screen.getByText("Tied Winners!")).toBeInTheDocument();
      expect(screen.getByTestId(`winner-item-${hostUserId}`)).toBeInTheDocument();
      expect(screen.getByTestId(`winner-item-${playerTwoId}`)).toBeInTheDocument();
    });

    it("allows host to start the next round with category selection", () => {
      const handleNextRound = vi.fn().mockResolvedValue({ success: true });

      render(
        <RoundResultsCard
          isCreator={true}
          results={singleWinnerResults}
          winners={singleWinner}
          totalVotes={3}
          isStartingRound={false}
          actionError={null}
          onNextRound={handleNextRound}
        />
      );

      const nextBtn = screen.getByTestId("next-round-button");
      expect(nextBtn).toBeInTheDocument();
      fireEvent.click(nextBtn);

      expect(handleNextRound).toHaveBeenCalledWith("all");
    });

    it("hides next-round button for regular members and shows waiting indicator", () => {
      render(
        <RoundResultsCard
          isCreator={false}
          results={singleWinnerResults}
          winners={singleWinner}
          totalVotes={3}
          isStartingRound={false}
          actionError={null}
          onNextRound={vi.fn()}
        />
      );

      expect(screen.queryByTestId("next-round-button")).not.toBeInTheDocument();
      expect(screen.getByTestId("waiting-for-host-next-round")).toHaveTextContent(
        "Waiting for the room host to start the next round..."
      );
    });
  });

  describe("6. RoomLobbyView Integrated Gameplay Flow", () => {
    let mockUseGameRound: ReturnType<typeof vi.fn>;
    let mockFrom: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      mockFrom = vi.fn().mockImplementation((table: string) => {
        if (table === "groups") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: validGroupId,
                    name: "Friday Night Crew",
                    creator_id: hostUserId,
                    invite_token: "activeToken12",
                    invite_enabled: true,
                    status: "active",
                    created_at: "2026-10-22T00:00:00Z",
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "group_members") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    { id: "m1", group_id: validGroupId, user_id: hostUserId, role: "creator", joined_at: "2026-10-22T00:00:00Z" },
                    { id: "m2", group_id: validGroupId, user_id: playerTwoId, role: "member", joined_at: "2026-10-22T00:05:00Z" },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: [
                { id: hostUserId, display_name: "HostPlayer", avatar_key: "avatar_1" },
                { id: playerTwoId, display_name: "Alex", avatar_key: "avatar_2" },
              ],
              error: null,
            }),
          }),
        };
      });

      vi.mocked(createClient).mockReturnValue({
        from: mockFrom,
        rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
        channel: vi.fn().mockReturnValue({
          on: vi.fn().mockReturnThis(),
          subscribe: vi.fn((cb) => cb && cb("SUBSCRIBED")),
        }),
        removeChannel: vi.fn().mockResolvedValue("ok"),
      } as unknown as ReturnType<typeof createClient>);

      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { id: hostUserId } as unknown as useProfileModule.UseProfileReturn["user"],
        profile: {
          id: hostUserId,
          display_name: "HostPlayer",
          avatar_key: "avatar_1",
          is_anonymous: true,
          created_at: "2026-10-22T00:00:00Z",
          updated_at: "2026-10-22T00:00:00Z",
        },
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: vi.fn(),
        initializeGuest: vi.fn(),
        updateProfile: vi.fn(),
      });

      mockUseGameRound = vi.spyOn(useGameRoundModule, "useGameRound");
    });

    it("renders StartGameCard when in lobby without an active game", async () => {
      mockUseGameRound.mockReturnValue({
        hasActiveGame: false,
        gameId: null,
        isCreator: true,
        round: null,
        roundStatus: "idle",
        question: null,
        participants: [],
        myVoteTargetId: null,
        hasVoted: false,
        results: null,
        winners: [],
        voteCount: 0,
        totalEligibleVoters: 2,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: vi.fn(),
        clearActionError: vi.fn(),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("start-game-card")).toBeInTheDocument();
      });

      expect(screen.queryByTestId("active-voting-section")).not.toBeInTheDocument();
      expect(screen.queryByTestId("results-section")).not.toBeInTheDocument();
    });

    it("renders active voting section with question card, progress bar, and voting grid", async () => {
      mockUseGameRound.mockReturnValue({
        hasActiveGame: true,
        gameId: "game-101",
        isCreator: true,
        round: {
          id: "round-202",
          round_number: 1,
          category: "food",
          status: "voting",
          vote_count: 1,
          started_at: "2026-10-22T10:00:00Z",
          revealed_at: null,
          completed_at: null,
          question: {
            id: "q-1",
            prompt: "Who is most likely to order takeout while food is cooking?",
            category: "food",
            tone: "playful",
          },
          participants: mockParticipants,
          myVoteTargetId: null,
          results: null,
          winners: [],
        },
        roundStatus: "voting",
        question: {
          id: "q-1",
          prompt: "Who is most likely to order takeout while food is cooking?",
          category: "food",
          tone: "playful",
        },
        participants: mockParticipants,
        myVoteTargetId: null,
        hasVoted: false,
        results: null,
        winners: [],
        voteCount: 1,
        totalEligibleVoters: 3,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: vi.fn(),
        clearActionError: vi.fn(),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("active-voting-section")).toBeInTheDocument();
      });

      expect(screen.getByTestId("dilemma-card")).toBeInTheDocument();
      expect(screen.getByTestId("vote-progress-bar")).toBeInTheDocument();
      expect(screen.getByTestId("player-voting-grid")).toBeInTheDocument();
      expect(screen.getByTestId("host-reveal-controls")).toBeInTheDocument();
    });

    it("renders revealed results section with winners and tallies", async () => {
      mockUseGameRound.mockReturnValue({
        hasActiveGame: true,
        gameId: "game-101",
        isCreator: true,
        round: {
          id: "round-202",
          round_number: 1,
          category: "food",
          status: "revealed",
          vote_count: 2,
          started_at: "2026-10-22T10:00:00Z",
          revealed_at: "2026-10-22T10:05:00Z",
          completed_at: null,
          question: {
            id: "q-1",
            prompt: "Who is most likely to order takeout while food is cooking?",
            category: "food",
            tone: "playful",
          },
          participants: mockParticipants,
          myVoteTargetId: playerTwoId,
          results: [
            {
              target_user_id: playerTwoId,
              display_name: "Alex",
              avatar_key: "avatar_2",
              vote_count: 2,
              voters: [
                { voter_id: hostUserId, display_name: "HostPlayer", avatar_key: "avatar_1" },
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
        roundStatus: "revealed",
        question: {
          id: "q-1",
          prompt: "Who is most likely to order takeout while food is cooking?",
          category: "food",
          tone: "playful",
        },
        participants: mockParticipants,
        myVoteTargetId: playerTwoId,
        hasVoted: true,
        results: [
          {
            target_user_id: playerTwoId,
            display_name: "Alex",
            avatar_key: "avatar_2",
            vote_count: 2,
            voters: [
              { voter_id: hostUserId, display_name: "HostPlayer", avatar_key: "avatar_1" },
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
        voteCount: 2,
        totalEligibleVoters: 2,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: vi.fn(),
        clearActionError: vi.fn(),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("results-section")).toBeInTheDocument();
      });

      expect(screen.getByTestId("round-results-card")).toBeInTheDocument();
      expect(screen.getByTestId("next-round-button")).toBeInTheDocument();
      expect(screen.queryByTestId("active-voting-section")).not.toBeInTheDocument();
    });

    it("disables reveal results button when voting is incomplete and shows remaining count", async () => {
      mockUseGameRound.mockReturnValue({
        hasActiveGame: true,
        gameId: "game-101",
        isCreator: true,
        round: {
          id: "round-101",
          round_number: 1,
          category: "food",
          status: "voting",
          vote_count: 1,
          started_at: "2026-10-23T10:00:00Z",
          revealed_at: null,
          completed_at: null,
          question: {
            id: "q-1",
            prompt: "Who is most likely to order takeout while food is cooking?",
            category: "food",
            tone: "playful",
          },
          participants: mockParticipants,
          myVoteTargetId: null,
          results: null,
          winners: [],
        },
        roundStatus: "voting",
        question: {
          id: "q-1",
          prompt: "Who is most likely to order takeout while food is cooking?",
          category: "food",
          tone: "playful",
        },
        participants: mockParticipants,
        myVoteTargetId: null,
        hasVoted: false,
        results: null,
        winners: [],
        voteCount: 1,
        totalEligibleVoters: 3,
        isVotingComplete: false,
        unvotedCount: 2,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: vi.fn(),
        clearActionError: vi.fn(),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("reveal-results-button")).toBeInTheDocument();
      });

      const revealBtn = screen.getByTestId("reveal-results-button");
      expect(revealBtn).toBeDisabled();
      expect(screen.getByText(/Waiting for all players to vote \(2 remaining\)/)).toBeInTheDocument();
    });

    it("enables reveal results button when isVotingComplete is true and triggers revealResults on click", async () => {
      const mockReveal = vi.fn().mockResolvedValue({ success: true });
      mockUseGameRound.mockReturnValue({
        hasActiveGame: true,
        gameId: "game-101",
        isCreator: true,
        round: {
          id: "round-101",
          round_number: 1,
          category: "food",
          status: "voting",
          vote_count: 3,
          started_at: "2026-10-23T10:00:00Z",
          revealed_at: null,
          completed_at: null,
          question: {
            id: "q-1",
            prompt: "Who is most likely to order takeout while food is cooking?",
            category: "food",
            tone: "playful",
          },
          participants: mockParticipants.map((p) => ({ ...p, has_voted: true })),
          myVoteTargetId: playerTwoId,
          results: null,
          winners: [],
        },
        roundStatus: "voting",
        question: {
          id: "q-1",
          prompt: "Who is most likely to order takeout while food is cooking?",
          category: "food",
          tone: "playful",
        },
        participants: mockParticipants.map((p) => ({ ...p, has_voted: true })),
        myVoteTargetId: playerTwoId,
        hasVoted: true,
        results: null,
        winners: [],
        voteCount: 3,
        totalEligibleVoters: 3,
        isVotingComplete: true,
        unvotedCount: 0,
        isLoading: false,
        isRefreshing: false,
        error: null,
        actionError: null,
        isStartingRound: false,
        isSubmittingVote: false,
        isRevealingResults: false,
        realtimeStatus: "connected",
        refreshGameState: vi.fn(),
        startRound: vi.fn(),
        submitVote: vi.fn(),
        revealResults: mockReveal,
        clearActionError: vi.fn(),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("reveal-results-button")).toBeInTheDocument();
      });

      const revealBtn = screen.getByTestId("reveal-results-button");
      expect(revealBtn).toBeEnabled();
      expect(screen.getByText(/All votes are locked in! You can reveal results now/)).toBeInTheDocument();

      fireEvent.click(revealBtn);
      expect(mockReveal).toHaveBeenCalledTimes(1);
    });
  });
});

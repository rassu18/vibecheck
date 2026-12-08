import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import { RoomLobbyView } from "@/components/RoomLobbyView";
import RoomPage from "@/app/room/page";
import * as useProfileModule from "@/lib/hooks/useProfile";
import type { Profile } from "@/lib/hooks/useProfile";
import * as firebaseService from "@/lib/firebase/service";

vi.mock("@/lib/hooks/useProfile");
vi.mock("@/lib/firebase/service");

const mockRouterPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockRouterPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () =>
    new URLSearchParams("id=33333333-3333-3333-3333-333333333333"),
}));

describe("Room Lobby View & Access Lifecycle (Firebase)", () => {
  let mockInitializeGuest = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockUpdateProfile = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockRefreshProfile = vi.fn<() => Promise<Profile | null>>();
  let mockWriteText = vi.fn();
  let snapshotCallback: (() => void) | null = null;
  let mockUnsubscribe: ReturnType<typeof vi.fn<() => void>>;

  const mockUserId = "11111111-1111-1111-1111-111111111111";
  const otherUserId = "22222222-2222-2222-2222-222222222222";
  const validGroupId = "33333333-3333-3333-3333-333333333333";

  const mockUserProfile: Profile = {
    id: mockUserId,
    display_name: "HostPlayer",
    avatar_key: "avatar_1",
    is_anonymous: true,
    coins: 100,
    current_streak: 1,
    longest_streak: 1,
    created_at: "2026-10-22T00:00:00.000Z",
    updated_at: "2026-10-22T00:00:00.000Z",
  };

  const activeLobbyData = {
    notMember: false as const,
    group: {
      id: validGroupId,
      name: "Friday Night Crew",
      creator_id: mockUserId,
      invite_token: "activeToken12",
      invite_enabled: true,
      status: "active" as const,
      created_at: "2026-10-22T00:00:00.000Z",
    },
    members: [
      {
        id: `${validGroupId}_${mockUserId}`,
        user_id: mockUserId,
        role: "creator" as const,
        joined_at: "2026-10-22T00:00:00.000Z",
        display_name: "HostPlayer",
        avatar_key: "avatar_1",
        is_current_user: true,
      },
      {
        id: `${validGroupId}_${otherUserId}`,
        user_id: otherUserId,
        role: "member" as const,
        joined_at: "2026-10-22T00:05:00.000Z",
        display_name: "GuestFriend",
        avatar_key: "avatar_3",
        is_current_user: false,
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    snapshotCallback = null;
    mockUnsubscribe = vi.fn();

    mockInitializeGuest = vi.fn().mockResolvedValue(mockUserProfile);
    mockUpdateProfile = vi.fn().mockResolvedValue(mockUserProfile);
    mockRefreshProfile = vi.fn().mockResolvedValue(mockUserProfile);

    vi.mocked(firebaseService.getSquadLobby).mockResolvedValue(activeLobbyData);
    vi.mocked(firebaseService.subscribeSquadLobby).mockImplementation((_id, cb) => {
      snapshotCallback = cb;
      return () => {
        mockUnsubscribe();
      };
    });
    vi.mocked(firebaseService.rotateSquadInvite).mockResolvedValue({
      group_id: validGroupId,
      new_invite_token: "rotatedToken999",
    });
    vi.mocked(firebaseService.leaveSquad).mockResolvedValue(undefined);
    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue({
      has_active_game: false,
      group_id: validGroupId,
      is_creator: true,
      final_results: null,
    });
    vi.mocked(firebaseService.subscribeRoomGame).mockReturnValue(vi.fn());
    vi.mocked(firebaseService.getOrCreateDailyDrop).mockResolvedValue({
      drop_id: `${validGroupId}_2026-12-05`,
      drop_date: "2026-12-05",
      group_id: validGroupId,
      group_name: "Friday Night Crew",
      invite_code: "K7M9P",
      invite_token: "activeToken12",
      group_streak: 1,
      member_count: 2,
      is_solo_demo: false,
      total_questions: 3,
      completed_count: 0,
      has_completed_drop: false,
      waiting_for_count: 2,
      my_coins: 100,
      my_current_streak: 1,
      my_longest_streak: 1,
      rounds: [],
    });
    vi.mocked(firebaseService.getSquadLeaderboard).mockResolvedValue({
      group_id: validGroupId,
      entries: [],
    });

    mockWriteText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: mockWriteText },
      writable: true,
      configurable: true,
    });

    vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
      user: { uid: mockUserId, isAnonymous: true },
      profile: mockUserProfile,
      isLoading: false,
      error: null,
      isReady: true,
      refreshProfile: mockRefreshProfile,
      initializeGuest: mockInitializeGuest,
      updateProfile: mockUpdateProfile,
    });
  });

  describe("1. Parameter Validation & Access Guards", () => {
    it("invalid squad ID parameter prevents database queries and displays error state", () => {
      render(<RoomLobbyView groupId="not-a-valid-uuid" />);

      expect(screen.getByRole("heading", { name: /invalid room link/i })).toBeInTheDocument();
      expect(firebaseService.getSquadLobby).not.toHaveBeenCalled();
    });

    it("unauthenticated room access does NOT automatically sign in or query database", () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: null,
        profile: null,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      expect(screen.getByRole("heading", { name: /player profile required/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /set up player profile/i })).toBeInTheDocument();
      expect(firebaseService.getSquadLobby).not.toHaveBeenCalled();
      expect(mockInitializeGuest).not.toHaveBeenCalled();
    });

    it("displays safe access state when user is not a member", async () => {
      vi.mocked(firebaseService.getSquadLobby).mockResolvedValue({ notMember: true });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /private game room/i })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /join with invite code/i })).toBeInTheDocument();
      });
    });

    it("displays inactive state when room status is archived or closed", async () => {
      vi.mocked(firebaseService.getSquadLobby).mockResolvedValue({
        ...activeLobbyData,
        group: { ...activeLobbyData.group, status: "archived" },
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /room closed/i })).toBeInTheDocument();
      });
    });
  });

  describe("2. Active Lobby & Participant Roster", () => {
    it("renders active lobby with group name, participant count, and roster", async () => {
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
        expect(screen.getByText(/2\s*players/i)).toBeInTheDocument();
        expect(screen.getByText("HostPlayer")).toBeInTheDocument();
        expect(screen.getByText("GuestFriend")).toBeInTheDocument();
      });

      // 12-char token box and Today/Classic mode toggle are removed
      expect(screen.queryByTestId("lobby-invite-token")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mode-switch-classic")).not.toBeInTheDocument();
    });
  });

  describe("3. Recovery, Page Shell & Leave Flow", () => {
    it("handles query errors and allows retry", async () => {
      vi.mocked(firebaseService.getSquadLobby)
        .mockRejectedValueOnce(new Error("Network error"))
        .mockResolvedValueOnce(activeLobbyData);

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /connection issue/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /retry/i }));

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
      });
    });

    it("renders page shell with header brand and back navigation", async () => {
      await act(async () => {
        render(<RoomPage />);
      });

      const header = screen.getByRole("banner");
      expect(header).toBeInTheDocument();
      expect(within(header).getByText(/vibe/i)).toBeInTheDocument();
      expect(within(header).getByText(/check/i)).toBeInTheDocument();
      expect(within(header).getByText(/← back to home/i)).toBeInTheDocument();
    });

    it("allows ordinary member to leave room and navigates home", async () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { uid: otherUserId, isAnonymous: true },
        profile: { ...mockUserProfile, id: otherUserId, display_name: "GuestFriend" },
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /leave room/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /leave room/i }));

      await waitFor(() => {
        expect(firebaseService.leaveSquad).toHaveBeenCalledWith(otherUserId, validGroupId);
        expect(mockRouterPush).toHaveBeenCalledWith("/");
      });
    });

    it("unsubscribes from Firestore snapshot listener on unmount", async () => {
      const { unmount } = render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(firebaseService.subscribeSquadLobby).toHaveBeenCalledWith(
          validGroupId,
          expect.any(Function)
        );
      });

      snapshotCallback?.();
      unmount();
      expect(mockUnsubscribe).toHaveBeenCalled();
    });
  });
});

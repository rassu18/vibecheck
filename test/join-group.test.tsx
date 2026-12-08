import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import { JoinGroupFlow } from "@/components/JoinGroupFlow";
import JoinPage from "@/app/join/page";
import * as useProfileModule from "@/lib/hooks/useProfile";
import type { Profile } from "@/lib/hooks/useProfile";
import {
  joinSquadViaInvite,
  leaveSquad,
  previewSquadInvite,
} from "@/lib/firebase/service";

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
  useSearchParams: () => ({
    get: (param: string) => (param === "token" ? "url_token_123456" : null),
  }),
}));

describe("Invite Preview & Secure Group Joining (JoinGroupFlow)", () => {
  let mockInitializeGuest = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockUpdateProfile = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockRefreshProfile = vi.fn<() => Promise<Profile | null>>();
  let mockPreview = vi.fn();
  let mockJoin = vi.fn();
  let mockLeave = vi.fn();

  const mockProfile: Profile = {
    id: "11111111-1111-1111-1111-111111111111",
    display_name: "PixelPilot",
    avatar_key: "avatar_2",
    is_anonymous: true,
    coins: 100,
    current_streak: 1,
    longest_streak: 1,
    created_at: "2026-10-22T00:00:00.000Z",
    updated_at: "2026-10-22T00:00:00.000Z",
  };

  const mockValidPreview = {
    is_valid: true as const,
    group_id: "22222222-2222-2222-2222-222222222222",
    group_name: "Board Game Titans",
    member_count: 4,
  };

  const mockJoinSuccess = {
    group_id: "22222222-2222-2222-2222-222222222222",
    group_name: "Board Game Titans",
    role: "member" as const,
    already_member: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockInitializeGuest = vi.fn().mockResolvedValue(mockProfile);
    mockUpdateProfile = vi.fn().mockResolvedValue({
      ...mockProfile,
      display_name: "PixelUpdated",
    });
    mockRefreshProfile = vi.fn().mockResolvedValue(mockProfile);

    mockPreview = vi.mocked(previewSquadInvite);
    mockJoin = vi.mocked(joinSquadViaInvite);
    mockLeave = vi.mocked(leaveSquad);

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
  });

  describe("1. Entry & Validation Safeguards", () => {
    it("opening the join screen causes NO authentication and NO database writes", () => {
      render(<JoinGroupFlow />);

      expect(screen.getByRole("heading", { name: /join a game room/i })).toBeInTheDocument();
      expect(screen.getByLabelText(/room code/i)).toBeInTheDocument();

      expect(mockPreview).not.toHaveBeenCalled();
      expect(mockJoin).not.toHaveBeenCalled();
      expect(mockInitializeGuest).not.toHaveBeenCalled();
      expect(mockLeave).not.toHaveBeenCalled();
    });

    it("pre-filling from URL query param does not trigger preview or join automatically", () => {
      render(<JoinPage />);

      const input = screen.getByLabelText(/room code/i) as HTMLInputElement;
      expect(input.value).toBe("url_token_123456");

      expect(mockPreview).not.toHaveBeenCalled();
      expect(mockJoin).not.toHaveBeenCalled();
      expect(mockInitializeGuest).not.toHaveBeenCalled();
    });

    it("invalid token input prevents RPC invocation and displays validation error", () => {
      render(<JoinGroupFlow />);

      const previewBtn = screen.getByRole("button", { name: /preview room/i });

      fireEvent.click(previewBtn);
      expect(screen.getByText(/invalid room code length/i)).toBeInTheDocument();
      expect(mockPreview).not.toHaveBeenCalled();

      const input = screen.getByLabelText(/room code/i);
      fireEvent.change(input, { target: { value: "short" } });
      fireEvent.click(previewBtn);
      expect(screen.getByText(/invalid room code length/i)).toBeInTheDocument();
      expect(mockPreview).not.toHaveBeenCalled();

      fireEvent.change(input, { target: { value: "token@bad!" } });
      fireEvent.click(previewBtn);
      expect(mockPreview).not.toHaveBeenCalled();
    });
  });

  describe("2. Invite Preview Flow", () => {
    it("calls previewSquadInvite with exact expected arguments upon explicit submission", async () => {
      mockPreview.mockResolvedValueOnce(mockValidPreview);

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/room code/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });

      const previewBtn = screen.getByRole("button", { name: /preview room/i });
      fireEvent.click(previewBtn);

      await waitFor(() => {
        expect(mockPreview).toHaveBeenCalledWith("secureToken123");
      });

      expect(screen.getByRole("heading", { name: /room found!/i })).toBeInTheDocument();
      expect(screen.getByTestId("preview-group-name")).toHaveTextContent("Board Game Titans");
      expect(screen.getByTestId("preview-member-count")).toHaveTextContent(
        "4 players currently in lobby"
      );

      expect(mockJoin).not.toHaveBeenCalled();
    });

    it("safely handles invalid, expired, or disabled invite response without crashing", async () => {
      mockPreview.mockResolvedValueOnce({
        is_valid: false,
        message: "Invite link is invalid, expired, or disabled.",
      });

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/room code/i);
      fireEvent.change(input, { target: { value: "expiredToken12" } });

      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(
          screen.getByText(/invite link is invalid, expired, or disabled\./i)
        ).toBeInTheDocument();
      });

      expect(screen.queryByTestId("preview-group-name")).not.toBeInTheDocument();
    });

    it("blocks duplicate submissions while preview is in flight", async () => {
      let resolvePreview: (val: unknown) => void;
      mockPreview.mockReturnValueOnce(
        new Promise((resolve) => {
          resolvePreview = resolve;
        })
      );

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/room code/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });

      const previewBtn = screen.getByRole("button", { name: /preview room/i });
      fireEvent.click(previewBtn);
      fireEvent.click(previewBtn);
      fireEvent.click(previewBtn);

      expect(mockPreview).toHaveBeenCalledTimes(1);

      await act(async () => {
        resolvePreview!(mockValidPreview);
      });
    });
  });

  describe("3. Secure Group Joining Flow", () => {
    it("requires unauthenticated user to complete onboarding before joining", async () => {
      mockPreview.mockResolvedValueOnce(mockValidPreview);

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/room code/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });
      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /set up profile & join/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /set up profile & join/i }));

      const modal = screen.getByRole("dialog");
      expect(modal).toBeInTheDocument();
      expect(
        within(modal).getByRole("heading", { name: /set up your player profile/i })
      ).toBeInTheDocument();

      const nicknameInput = screen.getByLabelText(/your nickname/i);
      fireEvent.change(nicknameInput, { target: { value: "CaptainCool" } });

      mockInitializeGuest.mockResolvedValueOnce(mockProfile);
      mockJoin.mockResolvedValueOnce(mockJoinSuccess);
      const modalSubmit = screen.getByRole("button", { name: /continue to game/i });
      fireEvent.click(modalSubmit);

      await waitFor(() => {
        expect(mockInitializeGuest).toHaveBeenCalledWith("CaptainCool", "avatar_1");
        expect(mockJoin).toHaveBeenCalledWith(mockProfile.id, "secureToken123");
        expect(mockRouterPush).toHaveBeenCalledWith(
          `/room?id=${mockJoinSuccess.group_id}`
        );
      });
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("allows authenticated user to join with explicit confirmation", async () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { uid: mockProfile.id, isAnonymous: true },
        profile: mockProfile,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      mockPreview.mockResolvedValueOnce(mockValidPreview);
      mockJoin.mockResolvedValueOnce(mockJoinSuccess);

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/room code/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });
      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /confirm & join room/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /confirm & join room/i }));

      await waitFor(() => {
        expect(mockJoin).toHaveBeenCalledWith(mockProfile.id, "secureToken123");
        expect(screen.getByRole("heading", { name: /you're in the room!/i })).toBeInTheDocument();
        expect(screen.getByTestId("joined-group-name")).toHaveTextContent("Board Game Titans");
        expect(screen.getByText("member")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /enter room lobby/i })).toHaveAttribute(
          "href",
          `/room?id=${mockJoinSuccess.group_id}`
        );
      });

      expect(mockInitializeGuest).not.toHaveBeenCalled();
    });

    it("handles already_member response cleanly", async () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { uid: mockProfile.id, isAnonymous: true },
        profile: mockProfile,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      mockPreview.mockResolvedValueOnce(mockValidPreview);
      mockJoin.mockResolvedValueOnce({
        group_id: "22222222-2222-2222-2222-222222222222",
        group_name: "Board Game Titans",
        role: "creator",
        already_member: true,
      });

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/room code/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });
      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /confirm & join room/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /confirm & join room/i }));

      await waitFor(() => {
        expect(
          screen.getByRole("heading", { name: /you're already a member!/i })
        ).toBeInTheDocument();
        expect(screen.getByText("creator")).toBeInTheDocument();
      });
    });

    it("displays join errors and provides a retry path", async () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { uid: mockProfile.id, isAnonymous: true },
        profile: mockProfile,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      mockPreview.mockResolvedValueOnce(mockValidPreview);
      mockJoin
        .mockRejectedValueOnce(new Error("Invites for this group are currently paused"))
        .mockResolvedValueOnce(mockJoinSuccess);

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/room code/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });
      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /confirm & join room/i })).toBeInTheDocument();
      });

      const joinBtn = screen.getByRole("button", { name: /confirm & join room/i });
      fireEvent.click(joinBtn);

      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(
          screen.getByText(/invites for this group are currently paused/i)
        ).toBeInTheDocument();
      });

      fireEvent.click(joinBtn);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /you're in the room!/i })).toBeInTheDocument();
      });
    });
  });
});

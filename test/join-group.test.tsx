import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import { JoinGroupFlow } from "@/components/JoinGroupFlow";
import JoinPage from "@/app/join/page";
import * as useProfileModule from "@/lib/hooks/useProfile";
import type { Profile } from "@/lib/hooks/useProfile";
import { createClient } from "@/lib/supabase/client";

vi.mock("@/lib/hooks/useProfile");
vi.mock("@/lib/supabase/client");

vi.mock("next/navigation", () => ({
  useSearchParams: () => ({
    get: (param: string) => (param === "token" ? "url_token_123456" : null),
  }),
}));

describe("Invite Preview & Secure Group Joining (JoinGroupFlow)", () => {
  let mockInitializeGuest = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockUpdateProfile = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockRefreshProfile = vi.fn<() => Promise<Profile | null>>();
  let mockRpc = vi.fn();
  let mockFrom = vi.fn();

  const mockProfile: Profile = {
    id: "11111111-1111-1111-1111-111111111111",
    display_name: "PixelPilot",
    avatar_key: "avatar_2",
    is_anonymous: true,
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

    mockRpc = vi.fn();
    mockFrom = vi.fn();

    vi.mocked(createClient).mockReturnValue({
      rpc: mockRpc,
      from: mockFrom,
    } as unknown as ReturnType<typeof createClient>);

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
      expect(screen.getByLabelText(/invite token/i)).toBeInTheDocument();

      // Assert no RPC was invoked
      expect(mockRpc).not.toHaveBeenCalled();
      // Assert no auth initiation
      expect(mockInitializeGuest).not.toHaveBeenCalled();
      // Assert no direct database access
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("pre-filling from URL query param does not trigger preview or join automatically", () => {
      render(<JoinPage />);

      const input = screen.getByLabelText(/invite token/i) as HTMLInputElement;
      expect(input.value).toBe("url_token_123456");

      // Verify no auto-invocation occurs
      expect(mockRpc).not.toHaveBeenCalled();
      expect(mockInitializeGuest).not.toHaveBeenCalled();
    });

    it("invalid token input prevents RPC invocation and displays validation error", () => {
      render(<JoinGroupFlow />);

      const previewBtn = screen.getByRole("button", { name: /preview room/i });

      // Empty submission
      fireEvent.click(previewBtn);
      expect(
        screen.getByText(/invalid invite token length/i)
      ).toBeInTheDocument();
      expect(mockRpc).not.toHaveBeenCalled();

      // Short token (< 8 characters)
      const input = screen.getByLabelText(/invite token/i);
      fireEvent.change(input, { target: { value: "short" } });
      fireEvent.click(previewBtn);
      expect(screen.getByText(/invalid invite token length/i)).toBeInTheDocument();
      expect(mockRpc).not.toHaveBeenCalled();

      // Invalid characters
      fireEvent.change(input, { target: { value: "token@bad!" } });
      fireEvent.click(previewBtn);
      expect(screen.getByText(/invite token contains invalid characters/i)).toBeInTheDocument();
      expect(mockRpc).not.toHaveBeenCalled();
    });
  });

  describe("2. Invite Preview RPC Flow", () => {
    it("calls preview_group_invite with exact expected arguments upon explicit submission", async () => {
      mockRpc.mockResolvedValueOnce({
        data: mockValidPreview,
        error: null,
      });

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/invite token/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });

      const previewBtn = screen.getByRole("button", { name: /preview room/i });
      fireEvent.click(previewBtn);

      await waitFor(() => {
        expect(mockRpc).toHaveBeenCalledWith("preview_group_invite", {
          p_invite_token: "secureToken123",
        });
      });

      // Preview displays authorized info only
      expect(screen.getByRole("heading", { name: /room found!/i })).toBeInTheDocument();
      expect(screen.getByTestId("preview-group-name")).toHaveTextContent("Board Game Titans");
      expect(screen.getByTestId("preview-member-count")).toHaveTextContent("4 players currently in lobby");

      // Crucial: preview does NOT join group
      expect(mockRpc).not.toHaveBeenCalledWith("join_group_via_invite", expect.anything());
    });

    it("safely handles invalid, expired, or disabled invite response without crashing", async () => {
      mockRpc.mockResolvedValueOnce({
        data: {
          is_valid: false,
          message: "Invite link is invalid, expired, or disabled.",
        },
        error: null,
      });

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/invite token/i);
      fireEvent.change(input, { target: { value: "expiredToken12" } });

      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(
          screen.getByText(/invite link is invalid, expired, or disabled\./i)
        ).toBeInTheDocument();
      });

      // Room preview card should NOT be visible
      expect(screen.queryByTestId("preview-group-name")).not.toBeInTheDocument();
    });

    it("blocks duplicate submissions while preview is in flight", async () => {
      let resolveRpc: (val: unknown) => void;
      mockRpc.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveRpc = resolve;
        })
      );

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/invite token/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });

      const previewBtn = screen.getByRole("button", { name: /preview room/i });
      fireEvent.click(previewBtn);
      fireEvent.click(previewBtn);
      fireEvent.click(previewBtn);

      expect(mockRpc).toHaveBeenCalledTimes(1);

      await act(async () => {
        resolveRpc!({ data: mockValidPreview, error: null });
      });
    });
  });

  describe("3. Secure Group Joining Flow", () => {
    it("requires unauthenticated user to complete onboarding before joining", async () => {
      mockRpc.mockResolvedValueOnce({
        data: mockValidPreview,
        error: null,
      });

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/invite token/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });
      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /set up profile & join/i })).toBeInTheDocument();
      });

      // Clicking join when unauthenticated triggers onboarding modal
      fireEvent.click(screen.getByRole("button", { name: /set up profile & join/i }));

      const modal = screen.getByRole("dialog");
      expect(modal).toBeInTheDocument();
      expect(
        within(modal).getByRole("heading", { name: /set up your player profile/i })
      ).toBeInTheDocument();

      // Complete onboarding
      const nicknameInput = screen.getByLabelText(/your nickname/i);
      fireEvent.change(nicknameInput, { target: { value: "CaptainCool" } });

      mockRpc.mockResolvedValueOnce({
        data: mockJoinSuccess,
        error: null,
      });

      const modalSubmit = screen.getByRole("button", { name: /continue to game/i });
      fireEvent.click(modalSubmit);

      await waitFor(() => {
        expect(mockInitializeGuest).toHaveBeenCalledWith("CaptainCool", "avatar_1");
        expect(mockRpc).toHaveBeenCalledWith("join_group_via_invite", {
          p_invite_token: "secureToken123",
        });
      });
    });

    it("allows authenticated user to join with explicit confirmation", async () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { id: mockProfile.id } as unknown as useProfileModule.UseProfileReturn["user"],
        profile: mockProfile,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      mockRpc
        .mockResolvedValueOnce({
          data: mockValidPreview,
          error: null,
        })
        .mockResolvedValueOnce({
          data: mockJoinSuccess,
          error: null,
        });

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/invite token/i);
      fireEvent.change(input, { target: { value: "secureToken123" } });
      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /confirm & join room/i })).toBeInTheDocument();
      });

      // Explicit join confirmation
      fireEvent.click(screen.getByRole("button", { name: /confirm & join room/i }));

      await waitFor(() => {
        expect(mockRpc).toHaveBeenCalledWith("join_group_via_invite", {
          p_invite_token: "secureToken123",
        });
        expect(screen.getByRole("heading", { name: /you're in the room!/i })).toBeInTheDocument();
        expect(screen.getByTestId("joined-group-name")).toHaveTextContent("Board Game Titans");
        expect(screen.getByText("member")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /enter room lobby/i })).toHaveAttribute(
          "href",
          `/room?id=${mockJoinSuccess.group_id}`
        );
      });

      // Guest onboarding was NOT called because user was already authenticated
      expect(mockInitializeGuest).not.toHaveBeenCalled();
    });

    it("handles already_member response according to database contract without creating duplicate membership", async () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { id: mockProfile.id } as unknown as useProfileModule.UseProfileReturn["user"],
        profile: mockProfile,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      mockRpc
        .mockResolvedValueOnce({
          data: mockValidPreview,
          error: null,
        })
        .mockResolvedValueOnce({
          data: {
            group_id: "22222222-2222-2222-2222-222222222222",
            group_name: "Board Game Titans",
            role: "creator",
            already_member: true,
          },
          error: null,
        });

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/invite token/i);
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
        user: { id: mockProfile.id } as unknown as useProfileModule.UseProfileReturn["user"],
        profile: mockProfile,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      mockRpc
        .mockResolvedValueOnce({
          data: mockValidPreview,
          error: null,
        })
        .mockResolvedValueOnce({
          data: null,
          error: { message: "Invites for this group are currently paused" },
        })
        .mockResolvedValueOnce({
          data: mockJoinSuccess,
          error: null,
        });

      render(<JoinGroupFlow />);

      const input = screen.getByLabelText(/invite token/i);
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

      // Retry
      fireEvent.click(joinBtn);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /you're in the room!/i })).toBeInTheDocument();
      });
    });

    it("asserts no direct group or membership table inserts are introduced", async () => {
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { id: mockProfile.id } as unknown as useProfileModule.UseProfileReturn["user"],
        profile: mockProfile,
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      mockRpc
        .mockResolvedValueOnce({ data: mockValidPreview, error: null })
        .mockResolvedValueOnce({ data: mockJoinSuccess, error: null });

      render(<JoinGroupFlow />);

      fireEvent.change(screen.getByLabelText(/invite token/i), {
        target: { value: "secureToken123" },
      });
      fireEvent.click(screen.getByRole("button", { name: /preview room/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /confirm & join room/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /confirm & join room/i }));

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /you're in the room!/i })).toBeInTheDocument();
      });

      // Absolutely zero direct table operations
      expect(mockFrom).not.toHaveBeenCalled();
    });
  });
});

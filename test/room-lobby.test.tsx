import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import { RoomLobbyView } from "@/components/RoomLobbyView";
import RoomPage from "@/app/room/[groupId]/page";
import * as useProfileModule from "@/lib/hooks/useProfile";
import type { Profile } from "@/lib/hooks/useProfile";
import { createClient } from "@/lib/supabase/client";

vi.mock("@/lib/hooks/useProfile");
vi.mock("@/lib/supabase/client");

describe("Room Lobby View & Access Lifecycle (Milestone 4 Step 4B)", () => {
  let mockInitializeGuest = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockUpdateProfile = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockRefreshProfile = vi.fn<() => Promise<Profile | null>>();
  let mockRpc = vi.fn();
  let mockFrom = vi.fn();
  let mockWriteText = vi.fn();

  const mockUserId = "11111111-1111-1111-1111-111111111111";
  const otherUserId = "22222222-2222-2222-2222-222222222222";
  const validGroupId = "33333333-3333-3333-3333-333333333333";

  const mockUserProfile: Profile = {
    id: mockUserId,
    display_name: "HostPlayer",
    avatar_key: "avatar_1",
    is_anonymous: true,
    created_at: "2026-10-22T00:00:00.000Z",
    updated_at: "2026-10-22T00:00:00.000Z",
  };

  const mockActiveGroup = {
    id: validGroupId,
    name: "Friday Night Crew",
    creator_id: mockUserId,
    invite_token: "activeToken12",
    invite_enabled: true,
    status: "active" as const,
    created_at: "2026-10-22T00:00:00.000Z",
  };

  const mockMembers = [
    {
      id: "mem-1",
      group_id: validGroupId,
      user_id: mockUserId,
      role: "creator" as const,
      joined_at: "2026-10-22T00:00:00.000Z",
    },
    {
      id: "mem-2",
      group_id: validGroupId,
      user_id: otherUserId,
      role: "member" as const,
      joined_at: "2026-10-22T00:05:00.000Z",
    },
  ];

  const mockProfiles = [
    {
      id: mockUserId,
      display_name: "HostPlayer",
      avatar_key: "avatar_1",
    },
    {
      id: otherUserId,
      display_name: "GuestFriend",
      avatar_key: "avatar_3",
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();

    mockInitializeGuest = vi.fn().mockResolvedValue(mockUserProfile);
    mockUpdateProfile = vi.fn().mockResolvedValue(mockUserProfile);
    mockRefreshProfile = vi.fn().mockResolvedValue(mockUserProfile);

    mockRpc = vi.fn();
    mockFrom = vi.fn();

    vi.mocked(createClient).mockReturnValue({
      rpc: mockRpc,
      from: mockFrom,
    } as unknown as ReturnType<typeof createClient>);

    mockWriteText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: mockWriteText,
      },
      writable: true,
      configurable: true,
    });

    vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
      user: { id: mockUserId } as unknown as useProfileModule.UseProfileReturn["user"],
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
    it("invalid UUID parameter prevents database queries and displays error state", () => {
      render(<RoomLobbyView groupId="invalid-uuid-format" />);

      expect(screen.getByRole("heading", { name: /invalid room link/i })).toBeInTheDocument();
      expect(screen.getByText(/room identifier in the url is not a valid room format/i)).toBeInTheDocument();

      // Assert no database calls were made
      expect(mockFrom).not.toHaveBeenCalled();
      expect(mockRpc).not.toHaveBeenCalled();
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

      // Assert no auto-initialization or DB reads
      expect(mockInitializeGuest).not.toHaveBeenCalled();
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("displays safe access state when group query returns no row (RLS denied or non-member)", async () => {
      // Mock groups query returning null (RLS denied)
      const mockEq = vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: mockEq,
        }),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /private game room/i })).toBeInTheDocument();
        expect(screen.getByText(/you are not currently a member of this room/i)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /join with invite code/i })).toBeInTheDocument();
      });
    });

    it("displays inactive state when room status is archived or closed", async () => {
      const mockEq = vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: { ...mockActiveGroup, status: "archived" },
          error: null,
        }),
      });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: mockEq,
        }),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /room closed/i })).toBeInTheDocument();
        expect(screen.getByText(/is no longer active/i)).toBeInTheDocument();
      });
    });
  });

  describe("2. Active Lobby & Participant Roster", () => {
    beforeEach(() => {
      // Setup successful queries for group, members, and profiles
      mockFrom.mockImplementation((table: string) => {
        if (table === "groups") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: mockActiveGroup,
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
                  data: mockMembers,
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: mockProfiles,
                error: null,
              }),
            }),
          };
        }
        return { select: vi.fn() };
      });
    });

    it("renders active lobby with group name, participant count, and roster", async () => {
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
        expect(screen.getByText("Active Lobby")).toBeInTheDocument();
        expect(screen.getByText("2 ready")).toBeInTheDocument();
      });

      // Participant cards
      expect(screen.getByText("HostPlayer")).toBeInTheDocument();
      expect(screen.getByText("GuestFriend")).toBeInTheDocument();

      // Creator badge on host card
      expect(screen.getByTestId("creator-badge")).toHaveTextContent("Host");

      // "You" badge on current user card
      expect(screen.getByTestId("you-badge")).toHaveTextContent("You");
    });

    it("displays invite token and allows copying with safe feedback", async () => {
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("lobby-invite-token")).toHaveTextContent("activeToken12");
      });

      const copyBtn = screen.getByRole("button", { name: /copy invite token/i });
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(mockWriteText).toHaveBeenCalledWith("activeToken12");
        expect(screen.getByText(/copied!/i)).toBeInTheDocument();
      });
    });

    it("handles clipboard failure gracefully without falsely reporting success", async () => {
      mockWriteText.mockRejectedValueOnce(new Error("Clipboard denied"));

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("lobby-invite-token")).toHaveTextContent("activeToken12");
      });

      const copyBtn = screen.getByRole("button", { name: /copy invite token/i });
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(screen.queryByText(/copied!/i)).not.toBeInTheDocument();
        expect(
          screen.getByText(/failed to copy invite token\. please select and copy manually\./i)
        ).toBeInTheDocument();
      });
    });

    it("allows room creator to rotate the invite token using RPC", async () => {
      mockRpc.mockResolvedValueOnce({
        data: { group_id: validGroupId, new_invite_token: "rotatedToken99" },
        error: null,
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /rotate invite token/i })).toBeInTheDocument();
      });

      const rotateBtn = screen.getByRole("button", { name: /rotate invite token/i });
      fireEvent.click(rotateBtn);

      await waitFor(() => {
        expect(mockRpc).toHaveBeenCalledWith("rotate_group_invite_token", {
          p_group_id: validGroupId,
        });
        expect(screen.getByTestId("lobby-invite-token")).toHaveTextContent("rotatedToken99");
      });
    });

    it("hides rotate button for ordinary (non-creator) members", async () => {
      // User is not creator
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { id: otherUserId } as unknown as useProfileModule.UseProfileReturn["user"],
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
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
      });

      expect(screen.queryByRole("button", { name: /rotate invite token/i })).not.toBeInTheDocument();
    });

    it("manual refresh button triggers lobby data re-fetch", async () => {
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /refresh lobby/i })).toBeInTheDocument();
      });

      const refreshBtn = screen.getByRole("button", { name: /refresh lobby/i });
      fireEvent.click(refreshBtn);

      await waitFor(() => {
        // Assert multiple queries were issued due to refresh
        expect(mockFrom).toHaveBeenCalledWith("groups");
        expect(mockFrom).toHaveBeenCalledWith("group_members");
      });
    });
  });

  describe("3. Recovery & Page Shell Integration", () => {
    it("handles query errors and allows retry", async () => {
      const mockEq = vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: null,
          error: { message: "Database connection timed out" },
        }),
      });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: mockEq,
        }),
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /connection issue/i })).toBeInTheDocument();
        expect(screen.getByText(/database connection timed out/i)).toBeInTheDocument();
      });

      // Retry
      mockFrom.mockImplementation((table: string) => {
        if (table === "groups") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: mockActiveGroup,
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
                  data: mockMembers,
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: mockProfiles,
              error: null,
            }),
          }),
        };
      });

      fireEvent.click(screen.getByRole("button", { name: /retry/i }));

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
      });
    });

    it("renders page shell with header brand and back navigation", async () => {
      await act(async () => {
        render(<RoomPage params={Promise.resolve({ groupId: validGroupId })} />);
      });

      const header = screen.getByRole("banner");
      expect(header).toBeInTheDocument();
      expect(within(header).getByText(/friend/i)).toBeInTheDocument();
      expect(within(header).getByText(/loop/i)).toBeInTheDocument();
      expect(within(header).getByText(/← back to home/i)).toBeInTheDocument();
    });
  });
});

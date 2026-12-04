import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import { RoomLobbyView } from "@/components/RoomLobbyView";
import RoomPage from "@/app/room/page";
import * as useProfileModule from "@/lib/hooks/useProfile";
import type { Profile } from "@/lib/hooks/useProfile";
import { createClient } from "@/lib/supabase/client";

vi.mock("@/lib/hooks/useProfile");
vi.mock("@/lib/supabase/client");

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

describe("Room Lobby View & Access Lifecycle (Milestone 4 Step 4B)", () => {
  let mockInitializeGuest = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockUpdateProfile = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockRefreshProfile = vi.fn<() => Promise<Profile | null>>();
  let mockRpc = vi.fn();
  let mockFrom = vi.fn();
  let mockWriteText = vi.fn();
  let mockChannel: ReturnType<typeof vi.fn>;
  let mockRemoveChannel: ReturnType<typeof vi.fn>;
  let mockChannelOn: ReturnType<typeof vi.fn>;
  let mockChannelSubscribe: ReturnType<typeof vi.fn>;
  let activeOnCallback: ((payload: unknown) => void) | null = null;
  let activeStatusCallback: ((status: string) => void) | null = null;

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

    mockRpc = vi.fn().mockImplementation((fn: string) => {
      if (fn === "get_room_game_state") {
        return Promise.resolve({
          data: { has_active_game: false, group_id: validGroupId, is_creator: false },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });
    mockFrom = vi.fn();

    activeOnCallback = null;
    activeStatusCallback = null;

    mockChannelOn = vi.fn();
    mockChannelSubscribe = vi.fn();

    const mockChannelObj = {
      on: mockChannelOn,
      subscribe: mockChannelSubscribe,
    };

    mockChannelOn.mockImplementation(
      (type: string, filter: { table?: string } | undefined, callback: (payload: unknown) => void) => {
        if (!filter?.table || filter.table === "group_members") {
          activeOnCallback = callback;
        }
        return mockChannelObj;
      }
    );

    mockChannelSubscribe.mockImplementation((callback: (status: string) => void) => {
      const prev = activeStatusCallback;
      activeStatusCallback = (status: string) => {
        if (prev) prev(status);
        callback(status);
      };
      if (typeof callback === "function") {
        callback("SUBSCRIBED");
      }
      return mockChannelObj;
    });

    mockChannel = vi.fn().mockReturnValue(mockChannelObj);
    mockRemoveChannel = vi.fn().mockResolvedValue("ok");

    vi.mocked(createClient).mockReturnValue({
      rpc: mockRpc,
      from: mockFrom,
      channel: mockChannel,
      removeChannel: mockRemoveChannel,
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
      mockRpc.mockImplementation((fn: string) => {
        if (fn === "rotate_group_invite_token") {
          return Promise.resolve({
            data: { group_id: validGroupId, new_invite_token: "rotatedToken99" },
            error: null,
          });
        }
        if (fn === "get_room_game_state") {
          return Promise.resolve({
            data: { has_active_game: false, group_id: validGroupId, is_creator: false },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: null });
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
        render(<RoomPage />);
      });

      const header = screen.getByRole("banner");
      expect(header).toBeInTheDocument();
      expect(within(header).getByText(/vibe/i)).toBeInTheDocument();
      expect(within(header).getByText(/check/i)).toBeInTheDocument();
      expect(within(header).getByText(/← back to home/i)).toBeInTheDocument();
    });
  });

  describe("4. Realtime Synchronization & Event-as-Signal Lifecycle", () => {
    const setupActiveRoom = () => {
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
    };

    it("1. creates channel strictly for active room and listens on group_members", async () => {
      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(mockChannel).toHaveBeenCalledWith(`room-lobby:${validGroupId}`);
      });

      expect(mockChannelOn).toHaveBeenCalledWith(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "group_members",
          filter: `group_id=eq.${validGroupId}`,
        },
        expect.any(Function)
      );
      expect(mockChannelSubscribe).toHaveBeenCalled();
    });

    it("2. does NOT create subscription while unauthenticated, invalid, inactive, or not a member", async () => {
      // A. Invalid UUID
      const { unmount: unmountA } = render(<RoomLobbyView groupId="invalid-uuid-string" />);
      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /invalid room link/i })).toBeInTheDocument();
      });
      expect(mockChannel).not.toHaveBeenCalled();
      unmountA();

      // B. Unauthenticated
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
      const { unmount: unmountB } = render(<RoomLobbyView groupId={validGroupId} />);
      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /player profile required/i })).toBeInTheDocument();
      });
      expect(mockChannel).not.toHaveBeenCalled();
      unmountB();

      // C. Not a member (RLS returns no row)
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
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });
      const { unmount: unmountC } = render(<RoomLobbyView groupId={validGroupId} />);
      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /private game room/i })).toBeInTheDocument();
      });
      expect(mockChannel).not.toHaveBeenCalled();
      unmountC();
    });

    it("3. membership event triggers authoritative re-fetch using Event-as-Signal pattern", async () => {
      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
        expect(activeOnCallback).toBeTruthy();
      });

      // Update mock database responses to include a 3rd joined member
      const newUserId = "33333333-3333-3333-3333-333333333333";
      const updatedMembers = [
        ...mockMembers,
        {
          id: "mem-3",
          group_id: validGroupId,
          user_id: newUserId,
          role: "member" as const,
          joined_at: "2026-10-22T00:10:00.000Z",
        },
      ];
      const updatedProfiles = [
        ...mockProfiles,
        {
          id: newUserId,
          display_name: "PlayerThree",
          avatar_key: "avatar_5",
        },
      ];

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
                  data: updatedMembers,
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: updatedProfiles,
              error: null,
            }),
          }),
        };
      });

      // Fire realtime event (payload shape is irrelevant since it's treated strictly as signal)
      await act(async () => {
        activeOnCallback!({
          eventType: "INSERT",
          new: { id: "mem-3", group_id: validGroupId, user_id: newUserId },
        });
        // Wait for debounce timer (200ms) to trigger re-fetch
        await new Promise((r) => setTimeout(r, 250));
      });

      await waitFor(() => {
        expect(screen.getByText("PlayerThree")).toBeInTheDocument();
        expect(screen.getByText(/3 ready/i)).toBeInTheDocument();
      });
    });

    it("4. debounces rapid bursts of events into a single authoritative re-fetch", async () => {
      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(activeOnCallback).toBeTruthy();
      });

      const initialFromCalls = mockFrom.mock.calls.length;

      // Fire 3 events in rapid succession within 50ms
      await act(async () => {
        activeOnCallback!({ eventType: "INSERT", new: { id: "a" } });
        activeOnCallback!({ eventType: "INSERT", new: { id: "b" } });
        activeOnCallback!({ eventType: "INSERT", new: { id: "c" } });
        // Advance past the 200ms debounce
        await new Promise((r) => setTimeout(r, 260));
      });

      // Verify that after initial load, mockFrom was only queried for ONE batch of calls (groups, group_members, profiles)
      // instead of 3 batches
      const subsequentCalls = mockFrom.mock.calls.length - initialFromCalls;
      expect(subsequentCalls).toBeLessThanOrEqual(3);
    });

    it("5. SUBSCRIBED callback triggers catch-up refresh on connection or reconnection", async () => {
      // Don't auto-fire SUBSCRIBED on subscribe call
      const statusCallbacks: Array<(status: string) => void> = [];
      mockChannelSubscribe.mockImplementation((callback: (status: string) => void) => {
        statusCallbacks.push(callback);
        activeStatusCallback = (status: string) => {
          for (const cb of statusCallbacks) {
            cb(status);
          }
        };
        return { on: mockChannelOn, subscribe: mockChannelSubscribe };
      });

      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(mockChannelSubscribe).toHaveBeenCalled();
        expect(activeStatusCallback).toBeTruthy();
      });

      const callsBefore = mockFrom.mock.calls.length;

      // Simulate connection completion
      await act(async () => {
        activeStatusCallback!("SUBSCRIBED");
      });

      await waitFor(() => {
        expect(mockFrom.mock.calls.length).toBeGreaterThan(callsBefore);
      });
    });

    it("6. cleans up channel and cancels timers on unmount", async () => {
      setupActiveRoom();
      const { unmount } = render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(mockChannel).toHaveBeenCalled();
      });

      unmount();

      expect(mockRemoveChannel).toHaveBeenCalled();
    });

    it("7. handles subscription errors without crashing and preserves manual refresh", async () => {
      mockChannelSubscribe.mockImplementation((callback: (status: string) => void) => {
        activeStatusCallback = callback;
        if (typeof callback === "function") {
          callback("CHANNEL_ERROR");
        }
        return { on: mockChannelOn, subscribe: mockChannelSubscribe };
      });

      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
        // Verify degraded status pill is displayed
        expect(screen.getByTestId("realtime-status-degraded")).toHaveTextContent(/live sync paused/i);
      });

      // Manual refresh still works
      const refreshBtn = screen.getByRole("button", { name: /refresh lobby/i });
      fireEvent.click(refreshBtn);

      await waitFor(() => {
        expect(mockFrom).toHaveBeenCalledWith("groups");
      });
    });

    it("8. membership revocation clears roster and invite token and tears down channel", async () => {
      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
        expect(screen.getByText("activeToken12")).toBeInTheDocument();
      });

      // Next query returns null because user was kicked / revoked
      mockFrom.mockImplementation((table: string) => {
        if (table === "groups") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: null,
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      });

      // Fire delete event
      await act(async () => {
        activeOnCallback!({ eventType: "DELETE", old: { id: "mem-1" } });
        await new Promise((r) => setTimeout(r, 250));
      });

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /private game room/i })).toBeInTheDocument();
        expect(screen.queryByText("activeToken12")).not.toBeInTheDocument();
        expect(screen.queryByTestId("participant-roster")).not.toBeInTheDocument();
      });

      // Channel was removed upon loss of authorized membership
      expect(mockRemoveChannel).toHaveBeenCalled();
    });

    it("9. out-of-order responses cannot overwrite newer lobby data", async () => {
      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
        expect(activeOnCallback).toBeTruthy();
      });

      // Prepare an out-of-order scenario:
      // Request 1 is delayed; Request 2 resolves immediately with newer data.
      let resolveSlowRequest: (val: unknown) => void;
      const slowPromise = new Promise((resolve) => {
        resolveSlowRequest = resolve;
      });

      // When the first refresh occurs, group query will be delayed
      mockFrom.mockImplementationOnce((table: string) => {
        if (table === "groups") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockReturnValue(slowPromise),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        };
      });

      // Trigger first refresh via realtime event (hangs on slowPromise)
      await act(async () => {
        activeOnCallback!({ eventType: "INSERT" });
        await new Promise((r) => setTimeout(r, 250));
      });

      // Now set up second query to resolve immediately with updated name
      mockFrom.mockImplementation((table: string) => {
        if (table === "groups") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { ...mockActiveGroup, name: "FastUpdatedCrew" },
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

      // Trigger second refresh via realtime event (resolves immediately)
      await act(async () => {
        activeOnCallback!({ eventType: "INSERT" });
        await new Promise((r) => setTimeout(r, 250));
      });

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("FastUpdatedCrew");
      });

      // Now resolve the older slow request with stale data
      await act(async () => {
        resolveSlowRequest!({
          data: { ...mockActiveGroup, name: "StaleOldName" },
          error: null,
        });
      });

      // The stale older request must NOT overwrite the newer FastUpdatedCrew state
      expect(screen.getByTestId("room-name")).toHaveTextContent("FastUpdatedCrew");
      expect(screen.queryByText("StaleOldName")).not.toBeInTheDocument();
    });

    it("10. never uses raw event payload directly as authoritative state", async () => {
      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(activeOnCallback).toBeTruthy();
      });

      // Attempt to inject malicious or forged payload
      await act(async () => {
        activeOnCallback!({
          eventType: "INSERT",
          new: {
            id: "fake-id",
            display_name: "MALICIOUS_INJECTED_NAME",
            avatar_key: "avatar_1",
          },
        });
        await new Promise((r) => setTimeout(r, 250));
      });

      // The injected payload must NEVER be rendered into the DOM
      expect(screen.queryByText("MALICIOUS_INJECTED_NAME")).not.toBeInTheDocument();
    });

    it("11. does NOT subscribe to profiles or groups tables", async () => {
      setupActiveRoom();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(mockChannelOn).toHaveBeenCalled();
      });

      // Verify no listener on 'profiles' or 'groups'
      const registeredTables = mockChannelOn.mock.calls.map((call) => call[1]?.table);
      expect(registeredTables).toContain("group_members");
      expect(registeredTables).not.toContain("profiles");
      expect(registeredTables).not.toContain("groups");
    });

    it("12. clears stale participant data immediately if groupId prop changes", async () => {
      setupActiveRoom();
      const { rerender } = render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
      });

      // Delay response for new group
      const newGroupId = "44444444-4444-4444-4444-444444444444";
      let resolveSecond: (val: unknown) => void;
      const delayedGroupPromise = new Promise((resolve) => {
        resolveSecond = resolve;
      });

      mockFrom.mockImplementation((table: string) => {
        if (table === "groups") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockReturnValue(delayedGroupPromise),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      });

      rerender(<RoomLobbyView groupId={newGroupId} />);

      // Stale data from previous group must be cleared while new group loads
      expect(screen.queryByText("Friday Night Crew")).not.toBeInTheDocument();
      expect(screen.getByText(/loading room lobby.../i)).toBeInTheDocument();

      // Resolve delayed second room
      await act(async () => {
        resolveSecond!({
          data: { ...mockActiveGroup, id: newGroupId, name: "Second Room" },
          error: null,
        });
      });

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Second Room");
      });
    });
  });

  describe("5. Room Membership Lifecycle & Leave Room Flow", () => {
    let mockDeleteEqUser: ReturnType<typeof vi.fn>;
    let mockDeleteEqGroup: ReturnType<typeof vi.fn>;
    let mockDeleteFn: ReturnType<typeof vi.fn>;

    const setupMemberUser = () => {
      // Configure useProfile to return otherUserId (a regular member, not creator)
      vi.spyOn(useProfileModule, "useProfile").mockReturnValue({
        user: { id: otherUserId } as unknown as useProfileModule.UseProfileReturn["user"],
        profile: {
          id: otherUserId,
          display_name: "GuestFriend",
          avatar_key: "avatar_3",
          is_anonymous: true,
          created_at: "2026-10-22T00:00:00.000Z",
          updated_at: "2026-10-22T00:00:00.000Z",
        },
        isLoading: false,
        error: null,
        isReady: true,
        refreshProfile: mockRefreshProfile,
        initializeGuest: mockInitializeGuest,
        updateProfile: mockUpdateProfile,
      });

      mockDeleteEqUser = vi.fn().mockResolvedValue({ error: null });
      mockDeleteEqGroup = vi.fn().mockReturnValue({
        eq: mockDeleteEqUser,
      });
      mockDeleteFn = vi.fn().mockReturnValue({
        eq: mockDeleteEqGroup,
      });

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
            delete: mockDeleteFn,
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
    };

    it("1. allows ordinary member to leave room, deletes membership, and navigates home", async () => {
      setupMemberUser();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
        expect(screen.getByRole("button", { name: /leave room/i })).toBeInTheDocument();
      });

      // Member clicks "Leave Room" in the header
      const leaveBtn = screen.getByRole("button", { name: /leave room/i });
      fireEvent.click(leaveBtn);

      await waitFor(() => {
        expect(mockDeleteFn).toHaveBeenCalled();
        expect(mockDeleteEqGroup).toHaveBeenCalledWith("group_id", validGroupId);
        expect(mockDeleteEqUser).toHaveBeenCalledWith("user_id", otherUserId);
        expect(mockRouterPush).toHaveBeenCalledWith("/");
      });
    });

    it("2. allows ordinary member to leave when clicking 'Leave & Back to Home' at bottom", async () => {
      setupMemberUser();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /leave & back to home/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /leave & back to home/i }));

      await waitFor(() => {
        expect(mockDeleteFn).toHaveBeenCalled();
        expect(mockDeleteEqGroup).toHaveBeenCalledWith("group_id", validGroupId);
        expect(mockDeleteEqUser).toHaveBeenCalledWith("user_id", otherUserId);
        expect(mockRouterPush).toHaveBeenCalledWith("/");
      });
    });

    it("3. allows ordinary member to leave when clicking 'Join another group' and navigates to /join", async () => {
      setupMemberUser();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /join another group/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /join another group/i }));

      await waitFor(() => {
        expect(mockDeleteFn).toHaveBeenCalled();
        expect(mockDeleteEqGroup).toHaveBeenCalledWith("group_id", validGroupId);
        expect(mockDeleteEqUser).toHaveBeenCalledWith("user_id", otherUserId);
        expect(mockRouterPush).toHaveBeenCalledWith("/join");
      });
    });

    it("4. displays actionable error and prevents navigation if leave deletion fails", async () => {
      setupMemberUser();
      mockDeleteEqUser.mockResolvedValue({
        error: { message: "Database connection failed during leave" },
      });

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /leave room/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /leave room/i }));

      await waitFor(() => {
        expect(screen.getByTestId("leave-room-error")).toBeInTheDocument();
        expect(screen.getByText(/database connection failed during leave/i)).toBeInTheDocument();
      });

      // Navigation MUST be prevented so the user is not left in a stale state unknowingly
      expect(mockRouterPush).not.toHaveBeenCalled();
      // Lobby remains visible so user can retry
      expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
    });

    it("5. prevents creator from leaving room; hides header leave button and navigates directly on Back to Home", async () => {
      // Host / creator is logged in (mockUserId)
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

      mockDeleteFn = vi.fn();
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
            delete: mockDeleteFn,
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

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
      });

      // Creator does NOT have "Leave Room" button
      expect(screen.queryByRole("button", { name: /^leave room$/i })).not.toBeInTheDocument();

      // Bottom button for creator is "Back to Home", which navigates without deleting creator row
      const backHomeBtn = screen.getByRole("button", { name: /back to home/i });
      fireEvent.click(backHomeBtn);

      await waitFor(() => {
        expect(mockRouterPush).toHaveBeenCalledWith("/");
      });
      // Delete was never called
      expect(mockDeleteFn).not.toHaveBeenCalled();
    });

    it("6. strictly scopes delete to current user's ID, preventing unauthorized third-party deletion", async () => {
      setupMemberUser();
      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /leave room/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /leave room/i }));

      await waitFor(() => {
        expect(mockDeleteEqUser).toHaveBeenCalledWith("user_id", otherUserId);
        // Ensure it NEVER called delete with creator's ID or any other ID
        expect(mockDeleteEqUser).not.toHaveBeenCalledWith("user_id", mockUserId);
      });
    });

    it("7. unmounting or page refresh does NOT delete membership", async () => {
      setupMemberUser();
      const { unmount } = render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByTestId("room-name")).toHaveTextContent("Friday Night Crew");
      });

      // Simulate component unmount (such as ordinary route transition or browser refresh)
      unmount();

      // Unmounting must NEVER delete membership
      expect(mockDeleteFn).not.toHaveBeenCalled();
    });

    it("8. updates host lobby roster in real-time when another member leaves", async () => {
      // Host (mockUserId) is viewing the lobby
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
                  data: mockMembers, // Initially has HostPlayer and GuestFriend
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

      render(<RoomLobbyView groupId={validGroupId} />);

      await waitFor(() => {
        expect(screen.getByText("GuestFriend")).toBeInTheDocument();
        expect(screen.getByText(/2 ready/i)).toBeInTheDocument();
        expect(activeOnCallback).toBeTruthy();
      });

      // Member leaves: Database now returns only HostPlayer
      const remainingMembers = [mockMembers[0]];
      const remainingProfiles = [mockProfiles[0]];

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
                  data: remainingMembers,
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: remainingProfiles,
              error: null,
            }),
          }),
        };
      });

      // Realtime sends DELETE event to the host
      await act(async () => {
        activeOnCallback!({
          eventType: "DELETE",
          old: { id: "mem-2", group_id: validGroupId, user_id: otherUserId },
        });
        await new Promise((r) => setTimeout(r, 250));
      });

      await waitFor(() => {
        // GuestFriend is removed from the host's screen
        expect(screen.queryByText("GuestFriend")).not.toBeInTheDocument();
        // Count updates
        expect(screen.getByText(/1 ready/i)).toBeInTheDocument();
        expect(screen.getByText(/1 player/i)).toBeInTheDocument();
      });
    });
  });
});

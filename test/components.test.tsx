import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import { CreateGroupButton } from "@/components/CreateGroupButton";
import { ProfileSetupModal } from "@/components/ProfileSetupModal";
import { CreateGroupModal } from "@/components/CreateGroupModal";
import { HeroIllustration } from "@/components/HeroIllustration";
import Home from "@/app/page";
import * as useProfileModule from "@/lib/hooks/useProfile";
import type { Profile } from "@/lib/hooks/useProfile";
import { createClient } from "@/lib/supabase/client";

vi.mock("@/lib/hooks/useProfile");
vi.mock("@/lib/supabase/client");

describe("CreateGroupButton & Group Creation Flow", () => {
  let mockInitializeGuest = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockUpdateProfile = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockRefreshProfile = vi.fn<() => Promise<Profile | null>>();
  let mockRpc = vi.fn();
  let mockFrom = vi.fn();
  let mockWriteText = vi.fn();

  const mockProfile: Profile = {
    id: "11111111-1111-1111-1111-111111111111",
    display_name: "PixelPilot",
    avatar_key: "avatar_2",
    is_anonymous: true,
    created_at: "2026-10-22T00:00:00.000Z",
    updated_at: "2026-10-22T00:00:00.000Z",
  };

  const mockCreatedGroup = {
    group_id: "22222222-2222-2222-2222-222222222222",
    name: "Friday Night Gamers",
    invite_token: "abcd1234efgh",
    role: "creator" as const,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockInitializeGuest = vi.fn().mockResolvedValue(mockProfile);
    mockUpdateProfile = vi.fn().mockResolvedValue({
      ...mockProfile,
      display_name: "PixelUpdated",
    });
    mockRefreshProfile = vi.fn().mockResolvedValue(mockProfile);

    mockRpc = vi.fn().mockResolvedValue({
      data: mockCreatedGroup,
      error: null,
    });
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

  describe("1. Unauthenticated Users Flow", () => {
    it("renders the preview button and badge without player identity badge", () => {
      render(<CreateGroupButton />);
      const button = screen.getByRole("button", { name: /create a group/i });
      expect(button).toBeInTheDocument();
      expect(
        screen.getByText(/preview mode • group creation activates in milestone 2/i)
      ).toBeInTheDocument();
      expect(screen.queryByTestId("player-badge")).not.toBeInTheDocument();
    });

    it("directs unauthenticated users to onboarding modal before group creation", () => {
      render(<CreateGroupButton />);
      const button = screen.getByRole("button", { name: /create a group/i });

      // Modal not open initially
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      // Click button
      fireEvent.click(button);

      // Onboarding modal appears; group creation modal does NOT appear
      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(
        within(dialog).getByRole("heading", { name: /set up your player profile/i })
      ).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: /create a new group/i })).not.toBeInTheDocument();
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("displays validation error when submitting with an invalid display name", async () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      // Submit with empty input
      const submitBtn = screen.getByRole("button", { name: /continue to game/i });
      fireEvent.click(submitBtn);

      expect(
        screen.getByText(/display name must be at least 2 characters long/i)
      ).toBeInTheDocument();
      expect(mockInitializeGuest).not.toHaveBeenCalled();

      // Submit with 1 character
      const input = screen.getByLabelText(/your nickname/i);
      fireEvent.change(input, { target: { value: "A" } });
      fireEvent.click(submitBtn);

      expect(
        screen.getByText(/display name must be at least 2 characters long/i)
      ).toBeInTheDocument();
      expect(mockInitializeGuest).not.toHaveBeenCalled();
    });

    it("submits valid guest profile and calls initializeGuest", async () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/your nickname/i);
      fireEvent.change(input, { target: { value: "Sammy" } });
      expect(screen.getByText("5/30")).toBeInTheDocument();

      // Select avatar_4 preset
      const avatarBtn = screen.getByRole("radio", {
        name: /select avatar avatar 4/i,
      });
      fireEvent.click(avatarBtn);
      expect(avatarBtn).toHaveAttribute("aria-checked", "true");

      const submitBtn = screen.getByRole("button", { name: /continue to game/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(mockInitializeGuest).toHaveBeenCalledWith("Sammy", "avatar_4");
      });
    });

    it("displays error alert when guest initialization fails", async () => {
      mockInitializeGuest.mockResolvedValueOnce(null);

      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/your nickname/i);
      fireEvent.change(input, { target: { value: "Sammy" } });

      const submitBtn = screen.getByRole("button", { name: /continue to game/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(
          screen.getByText(/failed to set up profile\. please check your connection and try again\./i)
        ).toBeInTheDocument();
      });
    });

    it("dismisses modal when clicking Cancel button or Close icon", () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      expect(screen.getByRole("dialog")).toBeInTheDocument();

      // Click Cancel
      const cancelBtn = screen.getByRole("button", { name: /cancel/i });
      fireEvent.click(cancelBtn);

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  describe("2. Authenticated Profile & Group Creation Flow", () => {
    beforeEach(() => {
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
    });

    it("renders player badge showing display name and avatar glyph", () => {
      render(<CreateGroupButton />);

      const badge = screen.getByTestId("player-badge");
      expect(badge).toBeInTheDocument();
      expect(within(badge).getByText(/playing as/i)).toBeInTheDocument();
      expect(within(badge).getByText("PixelPilot")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /edit profile/i })).toBeInTheDocument();
    });

    it("opening the create-group flow does NOT call the RPC", () => {
      render(<CreateGroupButton />);
      const button = screen.getByRole("button", { name: /create a group/i });

      // Click button to open group creation modal
      fireEvent.click(button);

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(within(dialog).getByRole("heading", { name: /create a new group/i })).toBeInTheDocument();
      expect(screen.getByLabelText(/group name/i)).toBeInTheDocument();

      // Assert RPC was NOT called simply by opening the modal
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("invalid group names prevent the RPC call and display validation errors", async () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const submitBtn = screen.getByRole("button", { name: /create group/i });

      // Empty submission
      fireEvent.click(submitBtn);
      expect(screen.getByText(/group name must be at least 2 characters long/i)).toBeInTheDocument();
      expect(mockRpc).not.toHaveBeenCalled();

      // 1-character submission
      const input = screen.getByLabelText(/group name/i);
      fireEvent.change(input, { target: { value: "X" } });
      fireEvent.click(submitBtn);
      expect(screen.getByText(/group name must be at least 2 characters long/i)).toBeInTheDocument();
      expect(mockRpc).not.toHaveBeenCalled();

      // HTML / script tag submission
      fireEvent.change(input, { target: { value: "<script>alert(1)</script>" } });
      fireEvent.click(submitBtn);
      expect(screen.getByText(/group name contains invalid characters/i)).toBeInTheDocument();
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("valid submission calls create_group_secure with exact expected arguments", async () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/group name/i);
      fireEvent.change(input, { target: { value: "Friday Night Gamers" } });
      expect(screen.getByText("19/50")).toBeInTheDocument();

      const submitBtn = screen.getByRole("button", { name: /create group/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(mockRpc).toHaveBeenCalledWith("create_group_secure", {
          p_name: "Friday Night Gamers",
        });
      });
    });

    it("prevents duplicate submissions from issuing duplicate RPC calls", async () => {
      // Mock RPC with a delayed promise to simulate in-flight request
      let resolveRpc: (val: unknown) => void;
      mockRpc.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveRpc = resolve;
        })
      );

      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/group name/i);
      fireEvent.change(input, { target: { value: "Duplicate Guard Squad" } });

      const submitBtn = screen.getByRole("button", { name: /create group/i });
      fireEvent.click(submitBtn);
      // Attempt double-click / rapid spam
      fireEvent.click(submitBtn);
      fireEvent.click(submitBtn);

      // Verify RPC was only called once
      expect(mockRpc).toHaveBeenCalledTimes(1);

      // Resolve in-flight promise
      await act(async () => {
        resolveRpc!({ data: mockCreatedGroup, error: null });
      });
    });

    it("displays RPC errors and provides a retry path without clearing input", async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { message: "Group name already taken or invalid." },
      });

      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/group name/i) as HTMLInputElement;
      fireEvent.change(input, { target: { value: "Retro Arcade Club" } });

      const submitBtn = screen.getByRole("button", { name: /create group/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(screen.getByText(/group name already taken or invalid\./i)).toBeInTheDocument();
      });

      // Verify user's input is preserved for retry
      expect(input.value).toBe("Retro Arcade Club");

      // Successful retry
      mockRpc.mockResolvedValueOnce({
        data: mockCreatedGroup,
        error: null,
      });

      fireEvent.change(input, { target: { value: "Retro Arcade Club 2" } });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(mockRpc).toHaveBeenCalledWith("create_group_secure", {
          p_name: "Retro Arcade Club 2",
        });
      });
    });

    it("displays created group details upon successful creation", async () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/group name/i);
      fireEvent.change(input, { target: { value: "Friday Night Gamers" } });

      const submitBtn = screen.getByRole("button", { name: /create group/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /group created!/i })).toBeInTheDocument();
        expect(screen.getByTestId("created-group-name")).toHaveTextContent("Friday Night Gamers");
        expect(screen.getByText("Creator")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /enter room lobby/i })).toHaveAttribute(
          "href",
          `/room?id=${mockCreatedGroup.group_id}`
        );
      });
    });

    it("displays invite information only when present in authorized RPC response", async () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/group name/i);
      fireEvent.change(input, { target: { value: "Friday Night Gamers" } });

      const submitBtn = screen.getByRole("button", { name: /create group/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        const tokenDisplay = screen.getByTestId("invite-token-display");
        expect(tokenDisplay).toHaveTextContent("abcd1234efgh");
        expect(screen.getByRole("button", { name: /copy invite token/i })).toBeInTheDocument();
      });
    });

    it("handles copy-invite action: reports success only when clipboard succeeds", async () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/group name/i);
      fireEvent.change(input, { target: { value: "Friday Night Gamers" } });
      fireEvent.click(screen.getByRole("button", { name: /create group/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /copy invite token/i })).toBeInTheDocument();
      });

      const copyBtn = screen.getByRole("button", { name: /copy invite token/i });
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(mockWriteText).toHaveBeenCalledWith("abcd1234efgh");
        expect(screen.getByText(/copied!/i)).toBeInTheDocument();
      });
    });

    it("handles copy-invite failure gracefully without falsely reporting success", async () => {
      mockWriteText.mockRejectedValueOnce(new Error("Clipboard permission denied"));

      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/group name/i);
      fireEvent.change(input, { target: { value: "Friday Night Gamers" } });
      fireEvent.click(screen.getByRole("button", { name: /create group/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /copy invite token/i })).toBeInTheDocument();
      });

      const copyBtn = screen.getByRole("button", { name: /copy invite token/i });
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(mockWriteText).toHaveBeenCalledWith("abcd1234efgh");
        expect(screen.queryByText(/copied!/i)).not.toBeInTheDocument();
        expect(
          screen.getByText(/failed to copy invite token to clipboard\. please copy manually\./i)
        ).toBeInTheDocument();
      });
    });

    it("verifies no direct group table insert or service-role usage is introduced", async () => {
      render(<CreateGroupButton />);
      fireEvent.click(screen.getByRole("button", { name: /create a group/i }));

      const input = screen.getByLabelText(/group name/i);
      fireEvent.change(input, { target: { value: "Secure Room" } });
      fireEvent.click(screen.getByRole("button", { name: /create group/i }));

      await waitFor(() => {
        expect(mockRpc).toHaveBeenCalledTimes(1);
      });

      // Assert that from('groups').insert or from('group_members').insert was NEVER called
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("allows authenticated user to edit their profile via player badge", async () => {
      render(<CreateGroupButton />);
      const editBtn = screen.getByRole("button", { name: /edit profile/i });

      fireEvent.click(editBtn);

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(
        within(dialog).getByRole("heading", { name: /edit your profile/i })
      ).toBeInTheDocument();

      const input = screen.getByLabelText(/your nickname/i) as HTMLInputElement;
      expect(input.value).toBe("PixelPilot");

      // Change name and submit
      fireEvent.change(input, { target: { value: "PixelMaster" } });
      const saveBtn = screen.getByRole("button", { name: /save changes/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(mockUpdateProfile).toHaveBeenCalledWith("PixelMaster", "avatar_2");
      });
    });
  });
});

describe("CreateGroupModal Standalone Component", () => {
  it("dismisses on Escape key press", () => {
    const handleClose = vi.fn();

    render(<CreateGroupModal isOpen={true} onClose={handleClose} />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("limits group name input to 50 characters", () => {
    const handleClose = vi.fn();

    render(<CreateGroupModal isOpen={true} onClose={handleClose} />);

    const input = screen.getByLabelText(/group name/i);
    expect(input).toHaveAttribute("maxLength", "50");
  });
});

describe("ProfileSetupModal Standalone Component", () => {
  it("dismisses on Escape key press", () => {
    const handleClose = vi.fn();
    const handleInit = vi.fn().mockResolvedValue(null);

    render(
      <ProfileSetupModal
        isOpen={true}
        onClose={handleClose}
        initializeGuest={handleInit}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("limits nickname input to 30 characters", () => {
    const handleClose = vi.fn();
    const handleInit = vi.fn().mockResolvedValue(null);

    render(
      <ProfileSetupModal
        isOpen={true}
        onClose={handleClose}
        initializeGuest={handleInit}
      />
    );

    const input = screen.getByLabelText(/your nickname/i);
    expect(input).toHaveAttribute("maxLength", "30");
  });

  it("renders all 6 preset avatars in the radiogroup", () => {
    const handleClose = vi.fn();
    const handleInit = vi.fn().mockResolvedValue(null);

    render(
      <ProfileSetupModal
        isOpen={true}
        onClose={handleClose}
        initializeGuest={handleInit}
      />
    );

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(6);
  });
});

describe("HeroIllustration Component", () => {
  it("renders the 'Most Likely To' challenge preview card", () => {
    render(<HeroIllustration />);
    const matches = screen.getAllByText(/most likely to/i);
    expect(matches.length).toBeGreaterThanOrEqual(1);

    expect(screen.getByText(/3 of 4 voted/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /who is most likely to order takeout while food is actively cooking in the oven\?/i
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/votes hidden/i)).toBeInTheDocument();
  });
});

describe("Home Page", () => {
  it("renders brand name and product value proposition", () => {
    render(<Home />);

    // Header brand logo text
    const header = screen.getByRole("banner");
    expect(within(header).getByText(/vibe/i)).toBeInTheDocument();
    expect(within(header).getByText(/check/i)).toBeInTheDocument();

    // Main heading & description
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /party games for your inner circle\./i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/drop an invite link in your group chat/i)
    ).toBeInTheDocument();

    // Feature highlights
    expect(screen.getByText(/zero app friction/i)).toBeInTheDocument();
    expect(screen.getByText(/secret locked votes/i)).toBeInTheDocument();
    expect(screen.getByText(/viral recap cards/i)).toBeInTheDocument();
  });
});

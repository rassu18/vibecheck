import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { CreateGroupButton } from "@/components/CreateGroupButton";
import { ProfileSetupModal } from "@/components/ProfileSetupModal";
import { HeroIllustration } from "@/components/HeroIllustration";
import Home from "@/app/page";
import * as useProfileModule from "@/lib/hooks/useProfile";
import type { Profile } from "@/lib/hooks/useProfile";

vi.mock("@/lib/hooks/useProfile");

describe("CreateGroupButton Component", () => {
  let mockInitializeGuest = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockUpdateProfile = vi.fn<(displayName: string, avatarKey: string) => Promise<Profile | null>>();
  let mockRefreshProfile = vi.fn<() => Promise<Profile | null>>();

  const mockProfile: Profile = {
    id: "11111111-1111-1111-1111-111111111111",
    display_name: "PixelPilot",
    avatar_key: "avatar_2",
    is_anonymous: true,
    created_at: "2026-10-22T00:00:00.000Z",
    updated_at: "2026-10-22T00:00:00.000Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockInitializeGuest = vi.fn().mockResolvedValue(mockProfile);
    mockUpdateProfile = vi.fn().mockResolvedValue({
      ...mockProfile,
      display_name: "PixelUpdated",
    });
    mockRefreshProfile = vi.fn().mockResolvedValue(mockProfile);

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

  describe("Unauthenticated / Guest Onboarding Flow", () => {
    it("renders the preview button and badge without player identity badge", () => {
      render(<CreateGroupButton />);
      const button = screen.getByRole("button", { name: /create a group/i });
      expect(button).toBeInTheDocument();
      expect(
        screen.getByText(/preview mode • group creation activates in milestone 2/i)
      ).toBeInTheDocument();
      expect(screen.queryByTestId("player-badge")).not.toBeInTheDocument();
    });

    it("opens profile setup modal when clicking 'Create a Group' unauthenticated", () => {
      render(<CreateGroupButton />);
      const button = screen.getByRole("button", { name: /create a group/i });

      // Modal not open initially
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      // Click button
      fireEvent.click(button);

      // Modal appears
      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(
        within(dialog).getByRole("heading", { name: /set up your player profile/i })
      ).toBeInTheDocument();
      expect(screen.getByLabelText(/your nickname/i)).toBeInTheDocument();
      expect(screen.getByText("0/30")).toBeInTheDocument();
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

  describe("Authenticated Player Flow", () => {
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

    it("displays preview notice when clicking 'Create a Group' authenticated", () => {
      render(<CreateGroupButton />);
      const button = screen.getByRole("button", { name: /create a group/i });

      // Notice should not be visible initially
      expect(
        screen.queryByText(/milestone 1 foundation verified/i)
      ).not.toBeInTheDocument();

      // Click button
      fireEvent.click(button);

      // Notice appears, modal does NOT open
      expect(
        screen.getByText(/milestone 1 foundation verified/i)
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      // Dismiss notice
      const dismissButton = screen.getByRole("button", {
        name: /dismiss notice/i,
      });
      fireEvent.click(dismissButton);
      expect(
        screen.queryByText(/milestone 1 foundation verified/i)
      ).not.toBeInTheDocument();
    });

    it("opens profile edit modal when clicking Edit on player badge", async () => {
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
    expect(within(header).getByText(/friend/i)).toBeInTheDocument();
    expect(within(header).getByText(/loop/i)).toBeInTheDocument();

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

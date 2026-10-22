import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { CreateGroupButton } from "@/components/CreateGroupButton";
import { HeroIllustration } from "@/components/HeroIllustration";
import Home from "@/app/page";

describe("CreateGroupButton Component", () => {
  it("renders the preview button and badge", () => {
    render(<CreateGroupButton />);
    const button = screen.getByRole("button", { name: /create a group/i });
    expect(button).toBeInTheDocument();
    expect(
      screen.getByText(/preview mode • group creation activates in milestone 2/i)
    ).toBeInTheDocument();
  });

  it("displays preview notice when clicked and dismisses on user action", () => {
    render(<CreateGroupButton />);
    const button = screen.getByRole("button", { name: /create a group/i });

    // Notice should not be visible initially
    expect(
      screen.queryByText(/milestone 1 foundation verified/i)
    ).not.toBeInTheDocument();

    // Click button
    fireEvent.click(button);
    expect(
      screen.getByText(/milestone 1 foundation verified/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /group creation wizard, shareable invite links, and guest lobby are scheduled for milestone 2/i
      )
    ).toBeInTheDocument();

    // Dismiss notice
    const dismissButton = screen.getByRole("button", {
      name: /dismiss notice/i,
    });
    fireEvent.click(dismissButton);
    expect(
      screen.queryByText(/milestone 1 foundation verified/i)
    ).not.toBeInTheDocument();
  });
});

describe("HeroIllustration Component", () => {
  it("renders the 'Most Likely To' challenge preview card", () => {
    render(<HeroIllustration />);
    // Badge specifically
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

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { detectUserRegion } from "@/lib/region";
import { selectRegionalDailyQuestions } from "@/lib/firebase/questions";
import {
  InviteSquadCard,
  buildWhatsAppInviteUrl,
  buildSmsInviteUrl,
} from "@/components/vibecheck/InviteSquadCard";

describe("Region Detection, Regional Question Packs & InviteSquadCard", () => {
  const originalResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;

  afterEach(() => {
    Intl.DateTimeFormat.prototype.resolvedOptions = originalResolvedOptions;
    vi.restoreAllMocks();
  });

  it("detects IN for Asia/Kolkata and US for America/New_York", () => {
    Intl.DateTimeFormat.prototype.resolvedOptions = () =>
      ({ timeZone: "Asia/Kolkata" } as Intl.ResolvedDateTimeFormatOptions);
    expect(detectUserRegion()).toBe("IN");

    Intl.DateTimeFormat.prototype.resolvedOptions = () =>
      ({ timeZone: "America/New_York" } as Intl.ResolvedDateTimeFormatOptions);
    expect(detectUserRegion()).toBe("US");

    Intl.DateTimeFormat.prototype.resolvedOptions = () =>
      ({ timeZone: "Europe/London" } as Intl.ResolvedDateTimeFormatOptions);
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-GB");
    expect(detectUserRegion()).toBe("GLOBAL");
  });

  it("selectRegionalDailyQuestions returns 5 questions (~80-85% regional and ~15-20% GLOBAL) for IN and US", () => {
    const inDrop = selectRegionalDailyQuestions("IN", 5);
    expect(inDrop).toHaveLength(5);
    expect(inDrop.filter((q) => q.region === "IN")).toHaveLength(4);
    expect(inDrop.filter((q) => q.region === "GLOBAL")).toHaveLength(1);

    const usDrop = selectRegionalDailyQuestions("US", 5);
    expect(usDrop).toHaveLength(5);
    expect(usDrop.filter((q) => q.region === "US")).toHaveLength(4);
    expect(usDrop.filter((q) => q.region === "GLOBAL")).toHaveLength(1);

    const globalDrop = selectRegionalDailyQuestions("GLOBAL", 5);
    expect(globalDrop).toHaveLength(5);
    expect(globalDrop.every((q) => q.region === "GLOBAL")).toBe(true);
  });

  it("formats WhatsApp and SMS share links with Room Code and zero localhost URLs", () => {
    const waUrl = buildWhatsAppInviteUrl("Midnight Crew", "K7M9P");
    expect(waUrl).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const decodedWa = decodeURIComponent(waUrl.replace("https://wa.me/?text=", ""));
    expect(decodedWa).toContain("Midnight Crew");
    expect(decodedWa).toContain("Room Code: K7M9P");
    expect(decodedWa).not.toContain("localhost");

    const smsUrl = buildSmsInviteUrl("Midnight Crew", "K7M9P");
    expect(smsUrl).toMatch(/^sms:\?body=/);
    const decodedSms = decodeURIComponent(smsUrl.replace("sms:?body=", ""));
    expect(decodedSms).toContain("Midnight Crew");
    expect(decodedSms).toContain("Room Code: K7M9P");
    expect(decodedSms).not.toContain("localhost");
  });

  it("renders InviteSquadCard with 5-char code, Copy Code feedback, WhatsApp & SMS buttons", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      writable: true,
      configurable: true,
    });

    render(
      <InviteSquadCard
        squadName="Chai Gang"
        inviteCode="K7M9P"
        inviteToken="token123"
      />
    );

    expect(screen.getByTestId("invite-squad-code")).toHaveTextContent("K7M9P");
    expect(screen.getByTestId("invite-whatsapp-link")).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/?text=")
    );
    expect(screen.getByTestId("invite-sms-link")).toHaveAttribute(
      "href",
      expect.stringContaining("sms:?body=")
    );

    fireEvent.click(screen.getByTestId("invite-copy-code-button"));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("K7M9P");
      expect(screen.getByText("Copied!")).toBeInTheDocument();
    });
  });
});

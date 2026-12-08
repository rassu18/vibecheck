import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { Share } from "@capacitor/share";

/**
 * Triggers a light tactile haptic feedback on native Android/iOS via Capacitor,
 * falling back to Web Vibration API on mobile browsers.
 */
export async function triggerVoteHaptic(): Promise<void> {
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
    return;
  } catch {
    // Fallback for web browsers
  }

  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(15);
    } catch {
      // Ignore unsupported environments
    }
  }
}

/**
 * Shares a room invite via native Capacitor Share sheet when available,
 * falling back to opening WhatsApp share URL on web.
 * Never embeds window.location.origin / localhost URLs.
 */
export async function shareSquadInvite(params: {
  squadName: string;
  inviteCode: string;
}): Promise<void> {
  const text = `Join my VibeCheck party room "${params.squadName}"! Open VibeCheck and enter Room Code: ${params.inviteCode}`;

  try {
    await Share.share({
      title: `Join ${params.squadName} on VibeCheck`,
      text,
      dialogTitle: "Invite friends to room",
    });
    return;
  } catch {
    // Fallback to WhatsApp web URL
  }

  if (typeof window !== "undefined") {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }
}

/**
 * Triggers a celebration success haptic on native Android/iOS via Capacitor,
 * falling back to a short double-tap vibration on mobile browsers.
 */
export async function triggerSuccessHaptic(): Promise<void> {
  try {
    await Haptics.notification({ type: NotificationType.Success });
    return;
  } catch {
    // Fallback for web browsers
  }

  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate([20, 40, 20]);
    } catch {
      // Ignore unsupported environments
    }
  }
}

/**
 * Shares a round results highlight via native Capacitor Share sheet when available,
 * falling back to opening WhatsApp share URL on web.
 */
export async function shareRoundResults(params: {
  squadName: string;
  roundNumber: number;
  inviteCode: string;
  mostPickedName?: string | null;
  mostPickedVotes?: number;
}): Promise<void> {
  const mvpLine = params.mostPickedName
    ? ` 👑 Main Character: ${params.mostPickedName} (${params.mostPickedVotes ?? 0} votes)!`
    : "";
  const text = `🎉 We just finished Round ${params.roundNumber} in "${params.squadName}" on VibeCheck!${mvpLine} Join with Room Code: ${params.inviteCode}`;

  try {
    await Share.share({
      title: `VibeCheck Round ${params.roundNumber} Results`,
      text,
      dialogTitle: "Share Round Results",
    });
    return;
  } catch {
    // Fallback to WhatsApp web URL
  }

  if (typeof window !== "undefined") {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }
}

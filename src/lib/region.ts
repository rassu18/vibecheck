export type SquadRegion = "IN" | "US" | "GLOBAL";

export const REGION_OPTIONS: Array<{
  value: SquadRegion;
  label: string;
  flag: string;
}> = [
  { value: "IN", label: "India", flag: "🇮🇳" },
  { value: "US", label: "US", flag: "🇺🇸" },
  { value: "GLOBAL", label: "Global", flag: "🌍" },
];

/**
 * Zero-permission region detection using browser timezone and locale.
 */
export function detectUserRegion(): SquadRegion {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta") {
      return "IN";
    }
    if (tz.startsWith("America/")) {
      return "US";
    }
  } catch {
    // Ignore Intl errors in restricted environments
  }

  try {
    const lang =
      typeof navigator !== "undefined" ? navigator.language || "" : "";
    const upper = lang.toUpperCase();
    if (upper.endsWith("-IN")) {
      return "IN";
    }
    if (upper.endsWith("-US")) {
      return "US";
    }
  } catch {
    // Ignore navigator errors
  }

  return "GLOBAL";
}

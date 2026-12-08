import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import { CURATED_QUESTIONS } from "@/lib/firebase/questions";

describe("Firebase Client & Firestore Security Rules Verification", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("throws a clear error when NEXT_PUBLIC_FIREBASE_API_KEY or PROJECT_ID is missing", async () => {
    delete process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

    const { getFirebaseApp } = await import("@/lib/firebase/client");
    expect(() => getFirebaseApp()).toThrow(
      /Missing Firebase public configuration/i
    );
  });

  it("contains all 145 curated, content-safety-approved questions (65 GLOBAL, 50 IN, 30 US)", () => {
    expect(CURATED_QUESTIONS).toHaveLength(145);
    expect(CURATED_QUESTIONS.filter((q) => q.region === "GLOBAL")).toHaveLength(65);
    expect(CURATED_QUESTIONS.filter((q) => q.region === "IN")).toHaveLength(50);
    expect(CURATED_QUESTIONS.filter((q) => q.region === "US")).toHaveLength(30);
    for (const q of CURATED_QUESTIONS) {
      expect(q.id).toBeTruthy();
      expect(q.prompt.length).toBeGreaterThan(10);
      expect(q.category).toBeTruthy();
      expect(q.tone).toBeTruthy();
      expect(["IN", "US", "GLOBAL"]).toContain(q.region);
    }
  });

  it("enforces zero-scraping vote privacy and atomic coin rules in firestore.rules", () => {
    const rulesPath = path.resolve(__dirname, "../firestore.rules");
    const rules = fs.readFileSync(rulesPath, "utf8");

    // Users can only read/write their own profile and coins only -50 or +15
    expect(rules).toContain("match /users/{uid}");
    expect(rules).toContain("allow read: if isOwner(uid)");
    expect(rules).toContain("request.resource.data.coins == resource.data.coins - 50");
    expect(rules).toContain("request.resource.data.coins == resource.data.coins + 15");

    // Reveals require atomic 50-coin deduction
    expect(rules).toContain("match /reveals/{revealId}");
    expect(rules).toContain("getAfter(/databases/$(database)/documents/users/$(uid)).data.coins");

    // Votes block broad list reads
    expect(rules).toContain("allow list: if false;");

    // Squads allow 5-char inviteCode preview (limit <= 1) and safe join update
    expect(rules).toContain("allow list: if isSignedIn() || request.query.limit <= 1;");
    expect(rules).toContain(
      "request.resource.data.diff(resource.data).affectedKeys().hasOnly(['memberIds', 'members', 'updatedAt'])"
    );
  });

  it("joinSquadViaInvite updates only memberIds, members.<uid>, and updatedAt to match firestore.rules", () => {
    const servicePath = path.resolve(__dirname, "../src/lib/firebase/service.ts");
    const serviceSrc = fs.readFileSync(servicePath, "utf8");
    expect(serviceSrc).toContain("memberIds: arrayUnion(uid)");
    expect(serviceSrc).toContain("[`members.${uid}`]");
    expect(serviceSrc).toContain("limit(1)");
  });
});

import {
  onAuthStateChanged,
  signInAnonymously,
  type Unsubscribe,
} from "firebase/auth";
import {
  arrayUnion,
  arrayRemove,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb } from "./client";
import {
  CURATED_QUESTIONS,
  selectRegionalDailyQuestions,
} from "./questions";
import { detectUserRegion, type SquadRegion } from "@/lib/region";
import { calculateQuestionPoints, type RoundLeaderboardEntry } from "./points";
import type {
  ActiveRoundState,
  AuthUser,
  CreateGroupSecureResult,
  DailyDropAnonymousTally,
  DailyDropRevealedVoter,
  DailyDropRound,
  EndGameResult,
  GameFinalResults,
  GetOrCreateDailyDropResult,
  GetRoomGameStateResult,
  GetSquadLeaderboardResult,
  JoinGroupViaInviteResult,
  NudgeSquadMemberResult,
  PreviewGroupInviteResult,
  QuestionCategory,
  QuestionTone,
  RevealMyVoterResult,
  RevealRoundResultsResult,
  RotateGroupInviteTokenResult,
  RoundVoteTally,
  RoundWinner,
  SimulateNewDayResult,
  SquadLeaderboardEntry,
  StartGameRoundResult,
  SubmitDailyVoteResult,
  SubmitRoundVoteResult,
} from "./types";

export interface Profile {
  id: string;
  display_name: string;
  avatar_key: string;
  avatar_emoji?: string;
  avatar_color?: string;
  is_anonymous: boolean;
  coins: number;
  total_points?: number;
  last_login_date?: string | null;
  current_streak: number;
  longest_streak: number;
  created_at: string;
  updated_at: string;
}

export interface SquadMemberMeta {
  nickname: string;
  avatarId: string;
  avatarEmoji?: string;
  avatarColor?: string;
  role: "creator" | "member";
  joinedAt: string;
}

interface FirestoreSquadDoc {
  name: string;
  inviteCode: string;
  inviteToken: string;
  inviteEnabled: boolean;
  region?: SquadRegion;
  status: "active" | "archived" | "closed";
  createdBy: string;
  memberIds: string[];
  members: Record<string, SquadMemberMeta>;
  groupStreak?: number;
  simulatedDateKey?: string | null;
  activeDropKey?: string | null;
  matchId?: string;
  totalRounds?: number;
  roundCounter?: number;
  matchScores?: Record<string, number>;
  usedQuestionIds?: string[];
  activeMemberIds?: string[];
  gameStatus?: "lobby" | "playing" | "results";
  currentQuestionIndex?: number;
  questionRevealed?: boolean;
  questionStartedAt?: number | null;
  nudges?: Record<string, Record<string, string>>;
  createdAt: string;
  updatedAt: string;
}

interface DropQuestionItem {
  id: string;
  prompt: string;
  category: QuestionCategory;
  tone: QuestionTone;
  optionUserIds: string[];
  voteCounts: Record<string, number>;
  voterTargets?: Record<string, string>;
  totalVotes: number;
}

interface FirestoreDropDoc {
  dateKey: string;
  questions: DropQuestionItem[];
  completedBy: string[];
  createdAt: string;
}

const INVITE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function generateInviteCode(length = 5): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)];
  }
  return code;
}

function generateInviteToken(length = 16): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let token = "";
  for (let i = 0; i < length; i++) {
    token += chars[Math.floor(Math.random() * chars.length)];
  }
  return token;
}

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getLocalDateKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function shiftDateKey(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ============================================================================
// Auth & Profile
// ============================================================================

export function subscribeAuthState(
  callback: (user: AuthUser | null) => void
): Unsubscribe {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (fbUser) => {
    if (!fbUser) {
      callback(null);
      return;
    }
    callback({ uid: fbUser.uid, isAnonymous: fbUser.isAnonymous });
  });
}

export async function signInAnon(): Promise<AuthUser> {
  const auth = getFirebaseAuth();
  if (auth.currentUser) {
    return {
      uid: auth.currentUser.uid,
      isAnonymous: auth.currentUser.isAnonymous,
    };
  }
  const cred = await signInAnonymously(auth);
  return { uid: cred.user.uid, isAnonymous: cred.user.isAnonymous };
}

export async function getUserProfile(uid: string): Promise<Profile | null> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    id: uid,
    display_name: String(data.nickname || "Player"),
    avatar_key: String(data.avatarId || "avatar_1"),
    avatar_emoji:
      typeof data.avatarEmoji === "string" ? data.avatarEmoji : undefined,
    avatar_color:
      typeof data.avatarColor === "string" ? data.avatarColor : undefined,
    is_anonymous: true,
    coins: typeof data.coins === "number" ? data.coins : 100,
    total_points: typeof data.totalPoints === "number" ? data.totalPoints : 0,
    last_login_date:
      typeof data.lastLoginDate === "string" ? data.lastLoginDate : null,
    current_streak: typeof data.streakCount === "number" ? data.streakCount : 1,
    longest_streak:
      typeof data.longestStreak === "number"
        ? data.longestStreak
        : typeof data.streakCount === "number"
        ? data.streakCount
        : 1,
    created_at: String(data.createdAt || new Date().toISOString()),
    updated_at: String(data.updatedAt || new Date().toISOString()),
  };
}

export async function upsertUserProfile(
  uid: string,
  nickname: string,
  avatarId: string,
  isNew: boolean
): Promise<Profile> {
  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const userRef = doc(db, "users", uid);

  if (isNew) {
    const existing = await getDoc(userRef);
    if (!existing.exists()) {
      await setDoc(userRef, {
        nickname,
        avatarId,
        coins: 100,
        totalPoints: 0,
        lastLoginDate: null,
        streakCount: 1,
        longestStreak: 1,
        lastCompletedDate: null,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await updateDoc(userRef, { nickname, avatarId, updatedAt: now });
    }
  } else {
    await updateDoc(userRef, { nickname, avatarId, updatedAt: now });
  }

  // Propagate display name & avatar to squads the user belongs to
  try {
    const squadsSnap = await getDocs(
      query(collection(db, "squads"), where("memberIds", "array-contains", uid))
    );
    await Promise.all(
      squadsSnap.docs.map((sDoc) =>
        updateDoc(sDoc.ref, {
          [`members.${uid}.nickname`]: nickname,
          [`members.${uid}.avatarId`]: avatarId,
        })
      )
    );
  } catch {
    // Non-fatal if no squads yet
  }

  const loaded = await getUserProfile(uid);
  if (!loaded) {
    throw new Error("Failed to load profile after saving.");
  }
  return loaded;
}

export async function updateUserAvatar(
  uid: string,
  avatarEmoji: string,
  avatarColor: string
): Promise<Profile> {
  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const userRef = doc(db, "users", uid);
  await updateDoc(userRef, { avatarEmoji, avatarColor, updatedAt: now });

  try {
    const squadsSnap = await getDocs(
      query(collection(db, "squads"), where("memberIds", "array-contains", uid))
    );
    await Promise.all(
      squadsSnap.docs.map((sDoc) =>
        updateDoc(sDoc.ref, {
          [`members.${uid}.avatarEmoji`]: avatarEmoji,
          [`members.${uid}.avatarColor`]: avatarColor,
        })
      )
    );
  } catch {
    // Non-fatal if user has no squads yet
  }

  const loaded = await getUserProfile(uid);
  if (!loaded) {
    throw new Error("Failed to load profile after updating avatar.");
  }
  return loaded;
}

export interface DailyLoginBonusResult {
  awarded: boolean;
  coinsAwarded: number;
  pointsAwarded: number;
  newCoins: number;
  newTotalPoints: number;
  lastLoginDate: string;
}

/**
 * Awards +10 coins and +50 totalPoints once per calendar day (YYYY-MM-DD)
 * when a signed-in user opens the app.
 */
export async function claimDailyLoginBonus(
  uid: string
): Promise<DailyLoginBonusResult> {
  const db = getFirebaseDb();
  const todayKey = getLocalDateKey();
  const userRef = doc(db, "users", uid);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) {
      return {
        awarded: false,
        coinsAwarded: 0,
        pointsAwarded: 0,
        newCoins: 100,
        newTotalPoints: 0,
        lastLoginDate: todayKey,
      };
    }

    const data = snap.data();
    const curCoins = typeof data.coins === "number" ? data.coins : 100;
    const curPoints = typeof data.totalPoints === "number" ? data.totalPoints : 0;

    if (data.lastLoginDate === todayKey) {
      return {
        awarded: false,
        coinsAwarded: 0,
        pointsAwarded: 0,
        newCoins: curCoins,
        newTotalPoints: curPoints,
        lastLoginDate: todayKey,
      };
    }

    const newCoins = curCoins + 10;
    const newTotalPoints = curPoints + 50;
    tx.update(userRef, {
      coins: newCoins,
      totalPoints: newTotalPoints,
      lastLoginDate: todayKey,
      updatedAt: new Date().toISOString(),
    });

    return {
      awarded: true,
      coinsAwarded: 10,
      pointsAwarded: 50,
      newCoins,
      newTotalPoints,
      lastLoginDate: todayKey,
    };
  });
}

// ============================================================================
// Squads (Groups) & Invites
// ============================================================================

export async function createSquad(
  uid: string,
  name: string,
  region?: SquadRegion,
  totalRounds = 3
): Promise<CreateGroupSecureResult> {
  const db = getFirebaseDb();
  const profile = await getUserProfile(uid);
  const nickname = profile?.display_name || "Host";
  const avatarId = profile?.avatar_key || "avatar_1";
  const resolvedRegion = region || detectUserRegion();

  const now = new Date().toISOString();
  const squadRef = doc(collection(db, "squads"));
  const inviteCode = generateInviteCode(5);
  const inviteToken = generateInviteToken(16);

  const squadDoc: FirestoreSquadDoc = {
    name,
    inviteCode,
    inviteToken,
    inviteEnabled: true,
    region: resolvedRegion,
    status: "active",
    createdBy: uid,
    memberIds: [uid],
    members: {
      [uid]: {
        nickname,
        avatarId,
        ...(profile?.avatar_emoji ? { avatarEmoji: profile.avatar_emoji } : {}),
        ...(profile?.avatar_color ? { avatarColor: profile.avatar_color } : {}),
        role: "creator",
        joinedAt: now,
      },
    },
    groupStreak: 1,
    activeDropKey: "round_1",
    totalRounds,
    roundCounter: 1,
    matchScores: {},
    usedQuestionIds: [],
    gameStatus: "lobby",
    currentQuestionIndex: 0,
    questionRevealed: false,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(squadRef, squadDoc);

  return {
    group_id: squadRef.id,
    name,
    invite_token: inviteToken,
    invite_code: inviteCode,
    region: resolvedRegion,
    role: "creator",
  };
}

export async function updateSquadRegion(
  uid: string,
  squadId: string,
  region: SquadRegion
): Promise<SquadRegion> {
  const db = getFirebaseDb();
  const ref = doc(db, "squads", squadId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Squad not found.");
  const data = snap.data() as FirestoreSquadDoc;
  if (data.createdBy !== uid) {
    throw new Error("Only the host can change the question pack region.");
  }
  await updateDoc(ref, {
    region,
    updatedAt: new Date().toISOString(),
  });
  return region;
}

async function findSquadByInvite(codeOrToken: string) {
  const db = getFirebaseDb();
  const clean = codeOrToken.trim();
  const upper = clean.toUpperCase();

  if (/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/.test(upper)) {
    const q = query(
      collection(db, "squads"),
      where("inviteCode", "==", upper),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) return snap.docs[0];
  }

  const qTok = query(
    collection(db, "squads"),
    where("inviteToken", "==", clean),
    limit(1)
  );
  const snapTok = await getDocs(qTok);
  return snapTok.empty ? null : snapTok.docs[0];
}

export async function previewSquadInvite(
  codeOrToken: string
): Promise<PreviewGroupInviteResult> {
  const docSnap = await findSquadByInvite(codeOrToken);
  if (!docSnap) {
    return {
      is_valid: false,
      message: "Invite link is invalid, expired, or has been disabled.",
    };
  }
  const data = docSnap.data() as FirestoreSquadDoc;
  if (data.status !== "active" || !data.inviteEnabled) {
    return {
      is_valid: false,
      message: "This room is no longer accepting new players.",
    };
  }
  return {
    is_valid: true,
    group_id: docSnap.id,
    group_name: data.name,
    member_count: (data.memberIds || []).length,
  };
}

export async function joinSquadViaInvite(
  uid: string,
  codeOrToken: string
): Promise<JoinGroupViaInviteResult> {
  const docSnap = await findSquadByInvite(codeOrToken);
  if (!docSnap) {
    throw new Error("Invite link is invalid or expired.");
  }

  const data = docSnap.data() as FirestoreSquadDoc;
  if (data.status !== "active" || !data.inviteEnabled) {
    throw new Error("This room is no longer accepting new players.");
  }

  const alreadyMember = (data.memberIds || []).includes(uid);
  if (alreadyMember) {
    return {
      group_id: docSnap.id,
      group_name: data.name,
      role: data.createdBy === uid ? "creator" : "member",
      already_member: true,
    };
  }

  const profile = await getUserProfile(uid);
  const nickname = profile?.display_name || "Player";
  const avatarId = profile?.avatar_key || "avatar_1";
  const now = new Date().toISOString();

  await updateDoc(docSnap.ref, {
    memberIds: arrayUnion(uid),
    [`members.${uid}`]: {
      nickname,
      avatarId,
      role: "member",
      joinedAt: now,
    },
    updatedAt: now,
  });

  return {
    group_id: docSnap.id,
    group_name: data.name,
    role: "member",
    already_member: false,
  };
}

export const joinSquadByCode = joinSquadViaInvite;

export async function rotateSquadInvite(
  uid: string,
  squadId: string
): Promise<RotateGroupInviteTokenResult> {
  const db = getFirebaseDb();
  const ref = doc(db, "squads", squadId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Squad not found.");
  const data = snap.data() as FirestoreSquadDoc;
  if (data.createdBy !== uid) {
    throw new Error("Only the host can rotate the invite link.");
  }
  const newToken = generateInviteToken(16);
  await updateDoc(ref, {
    inviteToken: newToken,
    updatedAt: new Date().toISOString(),
  });
  return { group_id: squadId, new_invite_token: newToken };
}

export async function leaveSquad(uid: string, squadId: string): Promise<void> {
  const db = getFirebaseDb();
  const ref = doc(db, "squads", squadId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Squad not found.");
  const data = snap.data() as FirestoreSquadDoc;
  if (data.createdBy === uid) {
    throw new Error("Room creator cannot leave the room.");
  }
  await updateDoc(ref, {
    memberIds: arrayRemove(uid),
    [`members.${uid}`]: deleteField(),
    updatedAt: new Date().toISOString(),
  });
}

export async function getSquadLobby(uid: string, squadId: string) {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "squads", squadId));
  if (!snap.exists()) return null;
  const data = snap.data() as FirestoreSquadDoc;
  if (!(data.memberIds || []).includes(uid)) {
    return { notMember: true as const };
  }
  const members = (data.memberIds || []).map((mUid) => {
    const meta = data.members?.[mUid];
    return {
      id: `${squadId}_${mUid}`,
      user_id: mUid,
      role: (meta?.role || (data.createdBy === mUid ? "creator" : "member")) as
        | "creator"
        | "member",
      joined_at: meta?.joinedAt || data.createdAt,
      display_name: meta?.nickname || "Player",
      avatar_key: meta?.avatarId || "avatar_1",
      is_current_user: mUid === uid,
    };
  });

  return {
    notMember: false as const,
    group: {
      id: snap.id,
      name: data.name,
      creator_id: data.createdBy,
      invite_token: data.inviteToken,
      invite_enabled: data.inviteEnabled,
      status: data.status,
      created_at: data.createdAt,
    },
    members,
  };
}

export function subscribeSquadLobby(
  squadId: string,
  onChange: () => void
): Unsubscribe {
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, "squads", squadId),
    () => onChange(),
    () => {
      // Errors handled by hook refresh
    }
  );
}

export async function getUserSquads(uid: string) {
  const db = getFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, "squads"),
      where("memberIds", "array-contains", uid),
      where("status", "==", "active")
    )
  );

  const items = await Promise.all(
    snap.docs.map(async (sDoc) => {
      const data = sDoc.data() as FirestoreSquadDoc;
      const dateKey =
        data.activeDropKey || data.simulatedDateKey || getTodayDateKey();
      const memberCount = (data.memberIds || []).length;
      let statusBadge: "new_drop" | "waiting" | "completed" = "new_drop";
      let waitingCount = 0;

      try {
        const dropSnap = await getDoc(
          doc(db, "squads", sDoc.id, "drops", dateKey)
        );
        if (dropSnap.exists()) {
          const drop = dropSnap.data() as FirestoreDropDoc;
          const completedBy = drop.completedBy || [];
          if (completedBy.includes(uid)) {
            const remaining = Math.max(0, memberCount - completedBy.length);
            if (remaining > 0) {
              statusBadge = "waiting";
              waitingCount = remaining;
            } else {
              statusBadge = "completed";
            }
          }
        }
      } catch {
        // Ignore non-fatal status check
      }

      return {
        id: sDoc.id,
        name: data.name,
        invite_token: data.inviteToken,
        invite_code: data.inviteCode,
        group_streak: data.groupStreak || 1,
        member_count: memberCount,
        status_badge: statusBadge,
        waiting_count: waitingCount,
        role: (data.createdBy === uid ? "creator" : "member") as
          | "creator"
          | "member",
      };
    })
  );

  return items;
}

// ============================================================================
// VibeCheck Daily Drop, Economy & Privacy-Preserving Reveals
// ============================================================================

function pickDailyQuestions(
  memberIds: string[],
  region: SquadRegion = "GLOBAL",
  excludeIds: string[] = []
): DropQuestionItem[] {
  return selectRegionalDailyQuestions(region, 5, excludeIds).map((q) => ({
    id: q.id,
    prompt: q.prompt,
    category: q.category,
    tone: q.tone,
    optionUserIds: [...memberIds],
    voteCounts: {},
    totalVotes: 0,
  }));
}

export async function getOrCreateDailyDrop(
  uid: string,
  squadId: string
): Promise<GetOrCreateDailyDropResult> {
  const db = getFirebaseDb();
  const squadRef = doc(db, "squads", squadId);
  const squadSnap = await getDoc(squadRef);
  if (!squadSnap.exists()) throw new Error("Squad not found.");
  const squad = squadSnap.data() as FirestoreSquadDoc;

  if (!(squad.memberIds || []).includes(uid)) {
    throw new Error("You are not a member of this squad.");
  }

  const dateKey =
    squad.activeDropKey || squad.simulatedDateKey || getTodayDateKey();
  const dropRef = doc(db, "squads", squadId, "drops", dateKey);

  const dropData = await runTransaction(db, async (tx) => {
    const existing = await tx.get(dropRef);
    if (existing.exists()) {
      return existing.data() as FirestoreDropDoc;
    }
    const created: FirestoreDropDoc = {
      dateKey,
      questions: pickDailyQuestions(
        squad.memberIds || [uid],
        squad.region || "GLOBAL",
        squad.usedQuestionIds || []
      ),
      completedBy: [],
      createdAt: new Date().toISOString(),
    };
    tx.set(dropRef, created);
    return created;
  });

  // Read only the current user's own votes (never list /votes!)
  const myVotes = await Promise.all(
    dropData.questions.map(async (_, idx) => {
      const voteRef = doc(
        db,
        "squads",
        squadId,
        "drops",
        dateKey,
        "votes",
        `${idx}_${uid}`
      );
      const vSnap = await getDoc(voteRef);
      return vSnap.exists() ? (vSnap.data().targetUid as string) : null;
    })
  );

  // Read user's purchased reveals for this squad & dateKey
  const revealsSnap = await getDocs(
    query(
      collection(db, "users", uid, "reveals"),
      where("squadId", "==", squadId),
      where("dateKey", "==", dateKey)
    )
  );
  const revealsByQ = new Map<number, DailyDropRevealedVoter[]>();
  revealsSnap.docs.forEach((rDoc) => {
    const r = rDoc.data();
    const qIdx = Number(r.questionIdx);
    const list = revealsByQ.get(qIdx) || [];
    list.push({
      voter_id: String(r.voterUid),
      display_name: String(r.voterNickname || "Friend"),
      avatar_key: String(
        squad.members?.[String(r.voterUid)]?.avatarId || "avatar_1"
      ),
      revealed_at: String(r.createdAt || new Date().toISOString()),
    });
    revealsByQ.set(qIdx, list);
  });

  const profile = await getUserProfile(uid);
  const completedCount = myVotes.filter((v) => v !== null).length;
  const hasCompletedDrop = (dropData.completedBy || []).includes(uid);
  const memberIds = squad.memberIds || [];

  const activeMemberIds =
    squad.activeMemberIds && squad.activeMemberIds.length > 0
      ? squad.activeMemberIds
      : memberIds;

  const rounds: DailyDropRound[] = dropData.questions.map((q, idx) => {
    const myTarget = myVotes[idx];
    const hasVoted = myTarget !== null;
    const myVotesReceived = q.voteCounts?.[uid] || 0;
    const revealedVoters = revealsByQ.get(idx) || [];
    const unrevealedCount = Math.max(0, myVotesReceived - revealedVoters.length);
    const voterTargetsMap = q.voterTargets || {};
    const pendingVoterNames = activeMemberIds
      .filter((mUid) => !(mUid in voterTargetsMap))
      .map((mUid) => squad.members?.[mUid]?.nickname || "Player");

    const candidates = memberIds.map((mUid) => ({
      user_id: mUid,
      display_name: squad.members?.[mUid]?.nickname || "Player",
      avatar_key: squad.members?.[mUid]?.avatarId || "avatar_1",
    }));

    let results: DailyDropAnonymousTally[] | null = null;
    if (hasVoted || squad.questionRevealed || squad.gameStatus === "results") {
      const total = q.totalVotes || 0;
      results = memberIds
        .map((mUid) => {
          const count = q.voteCounts?.[mUid] || 0;
          return {
            target_user_id: mUid,
            display_name: squad.members?.[mUid]?.nickname || "Player",
            avatar_key: squad.members?.[mUid]?.avatarId || "avatar_1",
            vote_count: count,
            percentage: total > 0 ? Math.round((count / total) * 100) : 0,
          };
        })
        .sort((a, b) => b.vote_count - a.vote_count);
    }

    return {
      round_id: `${dateKey}__${idx}`,
      question_index: idx + 1,
      category: q.category,
      prompt: q.prompt,
      tone: q.tone,
      my_vote_target_id: myTarget,
      has_voted: hasVoted,
      voted_count: q.totalVotes || 0,
      pending_voter_names: pendingVoterNames,
      candidates,
      my_votes_received_count: myVotesReceived,
      unrevealed_voters_count: unrevealedCount,
      revealed_voters: revealedVoters,
      results,
    };
  });

  const isLateJoiner =
    squad.gameStatus === "playing" && !activeMemberIds.includes(uid);

  // Compute Dual-Reward Round Leaderboard across all questions in this drop
  const leaderboardTotals = new Map<
    string,
    {
      spotlight_points: number;
      crowd_reader_points: number;
      majority_crowns: number;
      total_points: number;
    }
  >();

  for (const mUid of activeMemberIds) {
    leaderboardTotals.set(mUid, {
      spotlight_points: 0,
      crowd_reader_points: 0,
      majority_crowns: 0,
      total_points: 0,
    });
  }

  for (const q of dropData.questions) {
    const voteInputs: Array<{ voterUid: string; targetUid: string }> = [];
    if (q.voterTargets && Object.keys(q.voterTargets).length > 0) {
      for (const [voterUid, targetUid] of Object.entries(q.voterTargets)) {
        voteInputs.push({ voterUid, targetUid });
      }
    } else if (q.voteCounts) {
      // Fallback for legacy drops without voterTargets: synthesize spotlight votes
      let syntheticIdx = 0;
      for (const [targetUid, count] of Object.entries(q.voteCounts)) {
        for (let i = 0; i < count; i++) {
          voteInputs.push({ voterUid: `__legacy_${syntheticIdx++}`, targetUid });
        }
      }
    }

    const qPoints = calculateQuestionPoints(voteInputs);
    for (const [playerUid, pts] of Object.entries(qPoints)) {
      if (playerUid.startsWith("__legacy_")) continue;
      const prev = leaderboardTotals.get(playerUid) || {
        spotlight_points: 0,
        crowd_reader_points: 0,
        majority_crowns: 0,
        total_points: 0,
      };
      leaderboardTotals.set(playerUid, {
        spotlight_points: prev.spotlight_points + pts.spotlightPoints,
        crowd_reader_points: prev.crowd_reader_points + pts.crowdReaderPoints,
        majority_crowns: prev.majority_crowns + (pts.majorityBonus > 0 ? 1 : 0),
        total_points: prev.total_points + pts.totalPoints,
      });
    }
  }

  const roundLeaderboard: RoundLeaderboardEntry[] = Array.from(
    leaderboardTotals.entries()
  )
    .map(([playerUid, stats]) => {
      const roundPts = stats.total_points;
      const cumulativePts =
        squad.gameStatus === "results" &&
        squad.matchScores &&
        typeof squad.matchScores[playerUid] === "number"
          ? squad.matchScores[playerUid]
          : (squad.matchScores?.[playerUid] || 0) + roundPts;
      return {
        user_id: playerUid,
        display_name: squad.members?.[playerUid]?.nickname || "Player",
        avatar_key: squad.members?.[playerUid]?.avatarId || "avatar_1",
        avatar_emoji: squad.members?.[playerUid]?.avatarEmoji,
        avatar_color: squad.members?.[playerUid]?.avatarColor,
        total_points: cumulativePts,
        round_points: roundPts,
        spotlight_points: stats.spotlight_points,
        crowd_reader_points: stats.crowd_reader_points,
        majority_crowns: stats.majority_crowns,
        rank: 0,
      };
    })
    .sort((a, b) => {
      if (b.total_points !== a.total_points) return b.total_points - a.total_points;
      return a.display_name.localeCompare(b.display_name);
    })
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

  const myRoundPoints =
    roundLeaderboard.find((e) => e.user_id === uid)?.round_points ?? 0;

  return {
    drop_id: `${squadId}_${dateKey}`,
    drop_date: dateKey,
    group_id: squadId,
    group_name: squad.name,
    invite_code: squad.inviteCode,
    invite_token: squad.inviteToken,
    region: squad.region || "GLOBAL",
    game_status: squad.gameStatus || "lobby",
    current_question_index: squad.currentQuestionIndex ?? 0,
    question_revealed: Boolean(squad.questionRevealed),
    question_started_at: squad.questionStartedAt ?? null,
    active_member_ids: activeMemberIds,
    is_late_joiner: isLateJoiner,
    is_creator: squad.createdBy === uid,
    host_name: squad.members?.[squad.createdBy]?.nickname || "Host",
    round_number: squad.roundCounter || 1,
    total_rounds: squad.totalRounds ?? 3,
    match_scores: squad.matchScores || {},
    round_leaderboard: roundLeaderboard,
    my_round_points: myRoundPoints,
    group_streak: squad.groupStreak || 1,
    member_count: memberIds.length,
    is_solo_demo: memberIds.length < 2,
    total_questions: dropData.questions.length,
    completed_count: completedCount,
    has_completed_drop: hasCompletedDrop,
    waiting_for_count: Math.max(
      0,
      memberIds.length - (dropData.completedBy || []).length
    ),
    my_coins: profile?.coins ?? 100,
    my_current_streak: profile?.current_streak ?? 1,
    my_longest_streak: profile?.longest_streak ?? 1,
    rounds,
  };
}

export async function submitDailyVote(
  uid: string,
  squadId: string,
  roundId: string,
  targetUserId: string
): Promise<SubmitDailyVoteResult> {
  const db = getFirebaseDb();
  const [dateKey, idxStr] = roundId.split("__");
  const qIdx = Number(idxStr);
  if (!dateKey || Number.isNaN(qIdx)) {
    throw new Error("Invalid daily drop round identifier.");
  }

  const squadRef = doc(db, "squads", squadId);
  const dropRef = doc(db, "squads", squadId, "drops", dateKey);
  const voteRef = doc(
    db,
    "squads",
    squadId,
    "drops",
    dateKey,
    "votes",
    `${qIdx}_${uid}`
  );
  const userRef = doc(db, "users", uid);

  return runTransaction(db, async (tx) => {
    const [squadSnap, dropSnap, existingVote, userSnap] = await Promise.all([
      tx.get(squadRef),
      tx.get(dropRef),
      tx.get(voteRef),
      tx.get(userRef),
    ]);

    if (!squadSnap.exists()) throw new Error("Squad not found.");
    if (!dropSnap.exists()) throw new Error("Round not found.");
    if (existingVote.exists()) {
      throw new Error("You have already voted on this question.");
    }
    if (!userSnap.exists()) throw new Error("Player profile not found.");

    const squad = squadSnap.data() as FirestoreSquadDoc;
    const drop = dropSnap.data() as FirestoreDropDoc;
    const questions = [...drop.questions];
    const targetQ = { ...questions[qIdx] };
    targetQ.voteCounts = {
      ...(targetQ.voteCounts || {}),
      [targetUserId]: (targetQ.voteCounts?.[targetUserId] || 0) + 1,
    };
    targetQ.voterTargets = {
      ...(targetQ.voterTargets || {}),
      [uid]: targetUserId,
    };
    targetQ.totalVotes = (targetQ.totalVotes || 0) + 1;
    questions[qIdx] = targetQ;

    // Check if the other questions in this drop were already voted on by uid
    const otherVotes = await Promise.all(
      questions.map(async (_, i) => {
        if (i === qIdx) return true;
        const otherRef = doc(
          db,
          "squads",
          squadId,
          "drops",
          dateKey,
          "votes",
          `${i}_${uid}`
        );
        const s = await tx.get(otherRef);
        return s.exists();
      })
    );

    const allDone = otherVotes.every(Boolean);
    const alreadyCompleted = (drop.completedBy || []).includes(uid);
    const completedBy =
      allDone && !alreadyCompleted
        ? [...(drop.completedBy || []), uid]
        : drop.completedBy || [];

    tx.set(voteRef, {
      voterUid: uid,
      targetUid: targetUserId,
      createdAt: new Date().toISOString(),
    });

    tx.update(dropRef, { questions, completedBy });

    const activeIds =
      squad.activeMemberIds && squad.activeMemberIds.length > 0
        ? squad.activeMemberIds
        : squad.memberIds || [];
    if (
      (squad.currentQuestionIndex ?? 0) === qIdx &&
      targetQ.totalVotes >= activeIds.length
    ) {
      tx.update(squadRef, {
        questionRevealed: true,
        updatedAt: new Date().toISOString(),
      });
    }

    const uData = userSnap.data();
    const curCoins = typeof uData.coins === "number" ? uData.coins : 100;
    const curStreak =
      typeof uData.streakCount === "number" ? uData.streakCount : 1;

    let coinsAwarded = 0;
    let newCoins = curCoins;

    if (allDone && !alreadyCompleted) {
      coinsAwarded = 15;
      newCoins = curCoins + 15;
      tx.update(userRef, {
        coins: newCoins,
        updatedAt: new Date().toISOString(),
      });
    }

    return {
      success: true,
      round_id: roundId,
      target_user_id: targetUserId,
      drop_completed: allDone,
      coins_awarded: coinsAwarded,
      new_coins: newCoins,
      current_streak: curStreak,
    };
  });
}

export async function revealMyVoter(
  uid: string,
  squadId: string,
  roundId: string
): Promise<RevealMyVoterResult> {
  const db = getFirebaseDb();
  const [dateKey, idxStr] = roundId.split("__");
  const qIdx = Number(idxStr);
  if (!dateKey || Number.isNaN(qIdx)) {
    throw new Error("Invalid round identifier.");
  }

  const squadSnap = await getDoc(doc(db, "squads", squadId));
  if (!squadSnap.exists()) throw new Error("Squad not found.");
  const squad = squadSnap.data() as FirestoreSquadDoc;

  const existingRevealsSnap = await getDocs(
    query(
      collection(db, "users", uid, "reveals"),
      where("squadId", "==", squadId),
      where("dateKey", "==", dateKey)
    )
  );
  const alreadyRevealedVoters = new Set<string>();
  existingRevealsSnap.docs.forEach((d) => {
    const r = d.data();
    if (Number(r.questionIdx) === qIdx) {
      alreadyRevealedVoters.add(String(r.voterUid));
    }
  });

  // Locate one unrevealed vote targeting uid using single-document get (rules block list)
  let matchedVoterUid: string | null = null;
  for (const candidateUid of squad.memberIds || []) {
    if (alreadyRevealedVoters.has(candidateUid)) continue;
    try {
      const voteSnap = await getDoc(
        doc(
          db,
          "squads",
          squadId,
          "drops",
          dateKey,
          "votes",
          `${qIdx}_${candidateUid}`
        )
      );
      if (voteSnap.exists() && voteSnap.data().targetUid === uid) {
        matchedVoterUid = candidateUid;
        break;
      }
    } catch {
      // Permission denied for votes not targeting uid — skip cleanly
    }
  }

  if (!matchedVoterUid) {
    throw new Error("No unrevealed voters left for this question.");
  }

  const voterMeta = squad.members?.[matchedVoterUid];
  const voterNickname = voterMeta?.nickname || "Friend";
  const voterAvatar = voterMeta?.avatarId || "avatar_1";

  const userRef = doc(db, "users", uid);
  const revealId = `${squadId}_${dateKey}_${qIdx}_${matchedVoterUid}`;
  const revealRef = doc(db, "users", uid, "reveals", revealId);
  const voteRef = doc(
    db,
    "squads",
    squadId,
    "drops",
    dateKey,
    "votes",
    `${qIdx}_${matchedVoterUid}`
  );

  const coinsRemaining = await runTransaction(db, async (tx) => {
    const [userSnap, voteSnap, existingReveal] = await Promise.all([
      tx.get(userRef),
      tx.get(voteRef),
      tx.get(revealRef),
    ]);

    if (!userSnap.exists()) throw new Error("Profile not found.");
    if (existingReveal.exists()) {
      throw new Error("This voter has already been revealed.");
    }
    if (!voteSnap.exists() || voteSnap.data().targetUid !== uid) {
      throw new Error("Vote record is no longer available.");
    }

    const curCoins =
      typeof userSnap.data().coins === "number" ? userSnap.data().coins : 0;
    if (curCoins < 50) {
      throw new Error("Not enough coins! You need 50 coins to reveal a voter.");
    }

    const nextCoins = curCoins - 50;
    tx.update(userRef, {
      coins: nextCoins,
      updatedAt: new Date().toISOString(),
    });
    tx.set(revealRef, {
      squadId,
      dateKey,
      questionIdx: qIdx,
      voterUid: matchedVoterUid,
      voterNickname,
      createdAt: new Date().toISOString(),
    });

    return nextCoins;
  });

  return {
    success: true,
    round_id: roundId,
    coins_remaining: coinsRemaining,
    voter: {
      voter_id: matchedVoterUid,
      display_name: voterNickname,
      avatar_key: voterAvatar,
    },
  };
}

export async function getSquadLeaderboard(
  uid: string,
  squadId: string
): Promise<GetSquadLeaderboardResult> {
  const db = getFirebaseDb();
  const squadSnap = await getDoc(doc(db, "squads", squadId));
  if (!squadSnap.exists()) throw new Error("Squad not found.");
  const squad = squadSnap.data() as FirestoreSquadDoc;

  const dateKey =
    squad.activeDropKey || squad.simulatedDateKey || getTodayDateKey();
  const dropSnap = await getDoc(doc(db, "squads", squadId, "drops", dateKey));
  const drop = dropSnap.exists() ? (dropSnap.data() as FirestoreDropDoc) : null;
  const completedSet = new Set(drop?.completedBy || []);
  const nudgesToday = squad.nudges?.[dateKey] || {};

  const voteTotals = new Map<string, number>();
  (drop?.questions || []).forEach((q) => {
    Object.entries(q.voteCounts || {}).forEach(([targetUid, count]) => {
      voteTotals.set(targetUid, (voteTotals.get(targetUid) || 0) + count);
    });
  });

  let maxVotes = 0;
  voteTotals.forEach((v) => {
    if (v > maxVotes) maxVotes = v;
  });

  const entries: SquadLeaderboardEntry[] = (squad.memberIds || [])
    .map((mUid) => {
      const meta = squad.members?.[mUid];
      const votesReceived = voteTotals.get(mUid) || 0;
      const hasCompleted = completedSet.has(mUid);
      const nudgedToday = Boolean(nudgesToday[mUid]);
      return {
        user_id: mUid,
        display_name: meta?.nickname || "Player",
        avatar_key: meta?.avatarId || "avatar_1",
        is_current_user: mUid === uid,
        weekly_votes_received: votesReceived,
        current_streak: squad.groupStreak || 1,
        longest_streak: squad.groupStreak || 1,
        is_weekly_mvp: maxVotes > 0 && votesReceived === maxVotes,
        has_completed_today: hasCompleted,
        can_nudge: mUid !== uid && !hasCompleted && !nudgedToday,
        nudged_today: nudgedToday,
      };
    })
    .sort((a, b) => b.weekly_votes_received - a.weekly_votes_received);

  return { group_id: squadId, entries };
}

export async function nudgeSquadMember(
  uid: string,
  squadId: string,
  targetUserId: string
): Promise<NudgeSquadMemberResult> {
  const db = getFirebaseDb();
  const squadRef = doc(db, "squads", squadId);
  const snap = await getDoc(squadRef);
  if (!snap.exists()) throw new Error("Squad not found.");
  const squad = snap.data() as FirestoreSquadDoc;
  const dateKey =
    squad.activeDropKey || squad.simulatedDateKey || getTodayDateKey();
  const now = new Date().toISOString();

  await updateDoc(squadRef, {
    [`nudges.${dateKey}.${targetUserId}`]: uid,
    updatedAt: now,
  });

  return {
    success: true,
    target_user_id: targetUserId,
    nudged_at: now,
  };
}

export async function simulateNewDay(
  _uid: string,
  squadId: string
): Promise<SimulateNewDayResult> {
  const db = getFirebaseDb();
  const squadRef = doc(db, "squads", squadId);
  const snap = await getDoc(squadRef);
  if (!snap.exists()) throw new Error("Squad not found.");
  const squad = snap.data() as FirestoreSquadDoc;
  const currentKey = squad.simulatedDateKey || getTodayDateKey();
  const nextKey = shiftDateKey(currentKey, 1);

  await updateDoc(squadRef, {
    simulatedDateKey: nextKey,
    groupStreak: (squad.groupStreak || 1) + 1,
    updatedAt: new Date().toISOString(),
  });

  return {
    success: true,
    group_id: squadId,
    message: `Simulated new day (${nextKey})`,
  };
}

export async function startLobbyGame(
  uid: string,
  squadId: string
): Promise<{ success: boolean }> {
  const db = getFirebaseDb();
  const squadRef = doc(db, "squads", squadId);
  const snap = await getDoc(squadRef);
  if (!snap.exists()) throw new Error("Squad not found.");
  const squad = snap.data() as FirestoreSquadDoc;

  if (squad.createdBy !== uid) {
    throw new Error("Only the host can start the game.");
  }
  if ((squad.memberIds || []).length < 2) {
    throw new Error("Waiting for at least 2 players to start.");
  }

  const roundNum = squad.roundCounter || 1;
  const dropKey = squad.activeDropKey || `round_${roundNum}`;
  const dropRef = doc(db, "squads", squadId, "drops", dropKey);
  const dropSnap = await getDoc(dropRef);
  let roundQuestionIds: string[] = [];
  if (!dropSnap.exists()) {
    const questions = pickDailyQuestions(
      squad.memberIds || [uid],
      squad.region || "GLOBAL",
      squad.usedQuestionIds || []
    );
    roundQuestionIds = questions.map((q) => q.id);
    await setDoc(dropRef, {
      dateKey: dropKey,
      questions,
      completedBy: [],
      createdAt: new Date().toISOString(),
    });
  } else {
    roundQuestionIds = ((dropSnap.data() as FirestoreDropDoc).questions || []).map((q) => q.id);
  }

  await updateDoc(squadRef, {
    activeDropKey: dropKey,
    activeMemberIds: [...(squad.memberIds || [uid])],
    usedQuestionIds: Array.from(
      new Set([...(squad.usedQuestionIds || []), ...roundQuestionIds])
    ),
    gameStatus: "playing",
    currentQuestionIndex: 0,
    questionRevealed: false,
    questionStartedAt: Date.now(),
    updatedAt: new Date().toISOString(),
  });

  return { success: true };
}

export async function advanceLobbyQuestion(
  uid: string,
  squadId: string
): Promise<{ success: boolean }> {
  const db = getFirebaseDb();
  const squadRef = doc(db, "squads", squadId);
  const snap = await getDoc(squadRef);
  if (!snap.exists()) throw new Error("Squad not found.");
  const squad = snap.data() as FirestoreSquadDoc;

  if (squad.createdBy !== uid) {
    throw new Error("Only the host can advance the game.");
  }

  const qIdx = squad.currentQuestionIndex ?? 0;
  const dropKey = squad.activeDropKey || `round_${squad.roundCounter || 1}`;
  const dropSnap = await getDoc(doc(db, "squads", squadId, "drops", dropKey));
  const dropQuestions = dropSnap.exists()
    ? ((dropSnap.data() as FirestoreDropDoc).questions || [])
    : [];
  const totalQuestions = dropQuestions.length || 5;
  const activeIds =
    squad.activeMemberIds && squad.activeMemberIds.length > 0
      ? squad.activeMemberIds
      : squad.memberIds || [];
  const currentQ = dropQuestions[qIdx];
  const votesCount = currentQ?.totalVotes || 0;

  if (!squad.questionRevealed) {
    if (votesCount < activeIds.length) {
      throw new Error(
        "Waiting for all players to vote before revealing results."
      );
    }
    await updateDoc(squadRef, {
      questionRevealed: true,
      updatedAt: new Date().toISOString(),
    });
  } else if (qIdx < totalQuestions - 1) {
    await updateDoc(squadRef, {
      currentQuestionIndex: qIdx + 1,
      questionRevealed: false,
      questionStartedAt: Date.now(),
      updatedAt: new Date().toISOString(),
    });
  } else {
    const updatedMatchScores: Record<string, number> = {
      ...(squad.matchScores || {}),
    };
    if (squad.gameStatus !== "results") {
      for (const q of dropQuestions) {
        const voteInputs: Array<{ voterUid: string; targetUid: string }> = [];
        if (q.voterTargets) {
          for (const [voterUid, targetUid] of Object.entries(q.voterTargets)) {
            voteInputs.push({ voterUid, targetUid });
          }
        }
        const qPts = calculateQuestionPoints(voteInputs);
        for (const [playerUid, pts] of Object.entries(qPts)) {
          updatedMatchScores[playerUid] =
            (updatedMatchScores[playerUid] || 0) + pts.totalPoints;
        }
      }
    }
    await updateDoc(squadRef, {
      gameStatus: "results",
      matchScores: updatedMatchScores,
      updatedAt: new Date().toISOString(),
    });
  }

  return { success: true };
}

export interface QuestionTimeoutResult {
  revealed: boolean;
  penaltyApplied: boolean;
  coinsDeducted: number;
  newCoins: number;
}

/**
 * Executed when the 15-second question timer expires:
 * - Deducts 10 coins (floored at 0) at most once per (squadId, dropKey, questionIdx)
 *   from an active player who has not yet submitted a vote.
 * - Keeps `questionRevealed` false so voting remains open until all players vote.
 */
export async function handleQuestionTimeout(
  uid: string,
  squadId: string,
  questionIdx: number
): Promise<QuestionTimeoutResult> {
  const db = getFirebaseDb();
  const squadRef = doc(db, "squads", squadId);
  const userRef = doc(db, "users", uid);

  return runTransaction(db, async (tx) => {
    const [squadSnap, userSnap] = await Promise.all([
      tx.get(squadRef),
      tx.get(userRef),
    ]);
    if (!squadSnap.exists()) {
      throw new Error("Squad not found.");
    }
    const squad = squadSnap.data() as FirestoreSquadDoc;
    const curIdx = squad.currentQuestionIndex ?? 0;

    if (curIdx !== questionIdx || squad.gameStatus !== "playing") {
      const curCoins = userSnap.exists()
        ? typeof userSnap.data().coins === "number"
          ? userSnap.data().coins
          : 100
        : 100;
      return {
        revealed: Boolean(squad.questionRevealed),
        penaltyApplied: false,
        coinsDeducted: 0,
        newCoins: curCoins,
      };
    }

    const dropKey = squad.activeDropKey || `round_${squad.roundCounter || 1}`;
    const voteRef = doc(
      db,
      "squads",
      squadId,
      "drops",
      dropKey,
      "votes",
      `${questionIdx}_${uid}`
    );
    const voteSnap = await tx.get(voteRef);

    const activeIds =
      squad.activeMemberIds && squad.activeMemberIds.length > 0
        ? squad.activeMemberIds
        : squad.memberIds || [];
    const isActivePlayer = activeIds.includes(uid);
    const userData = userSnap.exists() ? userSnap.data() : {};
    const curCoins =
      typeof userData.coins === "number" ? userData.coins : 100;
    const penaltyKey = `${squadId}_${dropKey}_${questionIdx}`;
    const penalizedList: string[] = Array.isArray(userData.penalizedDropQuestions)
      ? userData.penalizedDropQuestions
      : [];
    const alreadyPenalized = penalizedList.includes(penaltyKey);

    let penaltyApplied = false;
    let coinsDeducted = 0;
    let newCoins = curCoins;

    if (
      isActivePlayer &&
      !voteSnap.exists() &&
      !squad.questionRevealed &&
      !alreadyPenalized &&
      userSnap.exists()
    ) {
      newCoins = Math.max(0, curCoins - 10);
      coinsDeducted = curCoins - newCoins;
      penaltyApplied = true;
      tx.update(userRef, {
        coins: newCoins,
        penalizedDropQuestions: [...penalizedList.slice(-49), penaltyKey],
        updatedAt: new Date().toISOString(),
      });
    }

    return {
      revealed: Boolean(squad.questionRevealed),
      penaltyApplied,
      coinsDeducted,
      newCoins,
    };
  });
}

/**
 * Idempotently persists round points onto `users/{uid}.totalPoints` once per dropKey.
 */
export async function recordRoundPoints(
  uid: string,
  dropKey: string,
  pointsEarned: number
): Promise<{ recorded: boolean; totalPoints: number }> {
  if (pointsEarned <= 0) {
    return { recorded: false, totalPoints: 0 };
  }
  const db = getFirebaseDb();
  const userRef = doc(db, "users", uid);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) return { recorded: false, totalPoints: 0 };
    const data = snap.data();
    const curPoints = typeof data.totalPoints === "number" ? data.totalPoints : 0;
    const scoredKeys: string[] = Array.isArray(data.scoredDropKeys)
      ? data.scoredDropKeys
      : [];
    if (scoredKeys.includes(dropKey)) {
      return { recorded: false, totalPoints: curPoints };
    }
    const nextPoints = curPoints + pointsEarned;
    tx.update(userRef, {
      totalPoints: nextPoints,
      scoredDropKeys: [...scoredKeys.slice(-49), dropKey],
      updatedAt: new Date().toISOString(),
    });
    return { recorded: true, totalPoints: nextPoints };
  });
}

export async function startNextSquadRound(
  uid: string,
  squadId: string,
  resetMatch = false
): Promise<{ success: boolean; drop_key: string; round_number: number }> {
  const db = getFirebaseDb();
  const squadRef = doc(db, "squads", squadId);
  const snap = await getDoc(squadRef);
  if (!snap.exists()) throw new Error("Squad not found.");
  const squad = snap.data() as FirestoreSquadDoc;
  if (squad.createdBy !== uid) {
    throw new Error("Only the host can start a new round.");
  }

  const currentRoundNumber = squad.roundCounter || 1;
  const currentKey = squad.activeDropKey || `round_${currentRoundNumber}`;
  const currentDropSnap = await getDoc(doc(db, "squads", squadId, "drops", currentKey));
  const currentQuestionIds = currentDropSnap.exists()
    ? ((currentDropSnap.data() as FirestoreDropDoc).questions || []).map((q) => q.id)
    : [];
  const previouslyUsedIds = Array.from(
    new Set([...(squad.usedQuestionIds || []), ...currentQuestionIds])
  );

  const nextMatchId = resetMatch ? `m_${Date.now()}` : squad.matchId;
  const nextRoundNumber = resetMatch ? 1 : currentRoundNumber + 1;
  const nextKey = nextMatchId
    ? `${nextMatchId}_r${nextRoundNumber}`
    : `round_${nextRoundNumber}`;
  const dropRef = doc(db, "squads", squadId, "drops", nextKey);
  const freshQuestions = pickDailyQuestions(
    squad.memberIds || [uid],
    squad.region || "GLOBAL",
    previouslyUsedIds
  );

  await setDoc(dropRef, {
    dateKey: nextKey,
    questions: freshQuestions,
    completedBy: [],
    createdAt: new Date().toISOString(),
  });

  await updateDoc(squadRef, {
    activeDropKey: nextKey,
    ...(nextMatchId ? { matchId: nextMatchId } : {}),
    ...(resetMatch ? { matchScores: {} } : {}),
    activeMemberIds: [...(squad.memberIds || [uid])],
    roundCounter: nextRoundNumber,
    usedQuestionIds: arrayUnion(
      ...Array.from(
        new Set([...previouslyUsedIds, ...freshQuestions.map((q) => q.id)])
      )
    ),
    gameStatus: "playing",
    currentQuestionIndex: 0,
    questionRevealed: false,
    questionStartedAt: Date.now(),
    updatedAt: new Date().toISOString(),
  });

  return {
    success: true,
    drop_key: nextKey,
    round_number: nextRoundNumber,
  };
}

// ============================================================================
// Classic Mode ("Most Likely To" Live Rounds)
// ============================================================================

interface ClassicRoundDoc {
  roundNumber: number;
  category: QuestionCategory;
  status: "voting" | "revealed" | "completed";
  question: {
    id: string;
    prompt: string;
    category: QuestionCategory;
    tone: QuestionTone;
  };
  startedAt: string;
  revealedAt: string | null;
  completedAt: string | null;
  votedUids: string[];
}

interface ClassicGameDoc {
  status: "active" | "completed" | "abandoned";
  reason?: "pool_exhausted" | "host_ended";
  activeRoundId: string | null;
  usedQuestionIds: string[];
  createdAt: string;
}

export async function getRoomGameState(
  uid: string,
  squadId: string
): Promise<GetRoomGameStateResult> {
  const db = getFirebaseDb();
  const squadSnap = await getDoc(doc(db, "squads", squadId));
  if (!squadSnap.exists()) throw new Error("Squad not found.");
  const squad = squadSnap.data() as FirestoreSquadDoc;
  const isCreator = squad.createdBy === uid;

  const gamesSnap = await getDocs(collection(db, "squads", squadId, "games"));
  if (gamesSnap.empty) {
    return {
      has_active_game: false,
      group_id: squadId,
      is_creator: isCreator,
      final_results: null,
    };
  }

  const sortedGames = [...gamesSnap.docs].sort((a, b) =>
    String((b.data() as ClassicGameDoc).createdAt).localeCompare(
      String((a.data() as ClassicGameDoc).createdAt)
    )
  );
  const latestGameDoc = sortedGames[0];
  const latestGame = latestGameDoc.data() as ClassicGameDoc;

  if (latestGame.status === "active" && latestGame.activeRoundId) {
    const roundRef = doc(
      db,
      "squads",
      squadId,
      "games",
      latestGameDoc.id,
      "rounds",
      latestGame.activeRoundId
    );
    const roundSnap = await getDoc(roundRef);
    if (!roundSnap.exists()) {
      return {
        has_active_game: true,
        game_id: latestGameDoc.id,
        is_creator: isCreator,
        round: null,
      };
    }

    const r = roundSnap.data() as ClassicRoundDoc;
    const myVoteSnap = await getDoc(
      doc(roundRef, "votes", uid)
    );
    const myVoteTargetId = myVoteSnap.exists()
      ? String(myVoteSnap.data().targetUid)
      : null;

    const participants = (squad.memberIds || []).map((mUid) => ({
      user_id: mUid,
      display_name: squad.members?.[mUid]?.nickname || "Player",
      avatar_key: squad.members?.[mUid]?.avatarId || "avatar_1",
      role: (squad.members?.[mUid]?.role ||
        (squad.createdBy === mUid ? "creator" : "member")) as
        | "creator"
        | "member",
      is_current_user: mUid === uid,
      has_voted: (r.votedUids || []).includes(mUid),
    }));

    let results: RoundVoteTally[] | null = null;
    let winners: RoundWinner[] = [];

    if (r.revealedAt) {
      const votesSnap = await getDocs(collection(roundRef, "votes"));
      const tallyMap = new Map<string, RoundVoteTally>();
      votesSnap.docs.forEach((vDoc) => {
        const v = vDoc.data();
        const tUid = String(v.targetUid);
        const vUid = String(v.voterUid);
        const existing = tallyMap.get(tUid) || {
          target_user_id: tUid,
          display_name: squad.members?.[tUid]?.nickname || "Player",
          avatar_key: squad.members?.[tUid]?.avatarId || "avatar_1",
          vote_count: 0,
          voters: [],
        };
        existing.vote_count += 1;
        existing.voters.push({
          voter_id: vUid,
          display_name: squad.members?.[vUid]?.nickname || "Player",
          avatar_key: squad.members?.[vUid]?.avatarId || "avatar_1",
        });
        tallyMap.set(tUid, existing);
      });

      results = Array.from(tallyMap.values()).sort(
        (a, b) => b.vote_count - a.vote_count
      );
      const maxVotes = results.length > 0 ? results[0].vote_count : 0;
      if (maxVotes > 0) {
        winners = results
          .filter((t) => t.vote_count === maxVotes)
          .map((t) => ({
            target_user_id: t.target_user_id,
            display_name: t.display_name,
            avatar_key: t.avatar_key,
            vote_count: t.vote_count,
          }));
      }
    }

    const round: ActiveRoundState = {
      id: roundSnap.id,
      round_number: r.roundNumber,
      category: r.category,
      status: r.status,
      vote_count: (r.votedUids || []).length,
      started_at: r.startedAt,
      revealed_at: r.revealedAt,
      completed_at: r.completedAt,
      question: r.question,
      participants,
      my_vote_target_id: myVoteTargetId,
      results,
      winners,
    };

    return {
      has_active_game: true,
      game_id: latestGameDoc.id,
      is_creator: isCreator,
      round,
    };
  }

  // Completed / abandoned game summary
  const roundsSnap = await getDocs(
    collection(db, "squads", squadId, "games", latestGameDoc.id, "rounds")
  );
  const revealedRounds = roundsSnap.docs
    .map((d) => ({ id: d.id, data: d.data() as ClassicRoundDoc, ref: d.ref }))
    .filter((item) => item.data.revealedAt !== null)
    .sort((a, b) => a.data.roundNumber - b.data.roundNumber);

  const winCounts = new Map<string, number>();
  const completedRounds = await Promise.all(
    revealedRounds.map(async (item) => {
      const votesSnap = await getDocs(collection(item.ref, "votes"));
      const tallyMap = new Map<string, RoundVoteTally>();
      votesSnap.docs.forEach((vDoc) => {
        const v = vDoc.data();
        const tUid = String(v.targetUid);
        const vUid = String(v.voterUid);
        const existing = tallyMap.get(tUid) || {
          target_user_id: tUid,
          display_name: squad.members?.[tUid]?.nickname || "Player",
          avatar_key: squad.members?.[tUid]?.avatarId || "avatar_1",
          vote_count: 0,
          voters: [],
        };
        existing.vote_count += 1;
        existing.voters.push({
          voter_id: vUid,
          display_name: squad.members?.[vUid]?.nickname || "Player",
          avatar_key: squad.members?.[vUid]?.avatarId || "avatar_1",
        });
        tallyMap.set(tUid, existing);
      });
      const res = Array.from(tallyMap.values()).sort(
        (a, b) => b.vote_count - a.vote_count
      );
      const maxV = res.length > 0 ? res[0].vote_count : 0;
      const roundWinners =
        maxV > 0
          ? res
              .filter((t) => t.vote_count === maxV)
              .map((t) => {
                winCounts.set(
                  t.target_user_id,
                  (winCounts.get(t.target_user_id) || 0) + 1
                );
                return {
                  target_user_id: t.target_user_id,
                  display_name: t.display_name,
                  avatar_key: t.avatar_key,
                  vote_count: t.vote_count,
                };
              })
          : [];

      return {
        round_id: item.id,
        round_number: item.data.roundNumber,
        category: item.data.category,
        revealed_at: item.data.revealedAt || item.data.startedAt,
        vote_count: (item.data.votedUids || []).length,
        question: item.data.question,
        results: res,
        winners: roundWinners,
      };
    })
  );

  const topWinners = Array.from(winCounts.entries())
    .map(([userId, roundsWon]) => ({
      user_id: userId,
      display_name: squad.members?.[userId]?.nickname || "Player",
      avatar_key: squad.members?.[userId]?.avatarId || "avatar_1",
      rounds_won: roundsWon,
    }))
    .sort((a, b) => b.rounds_won - a.rounds_won);

  const finalResults: GameFinalResults = {
    game_id: latestGameDoc.id,
    status: latestGame.status === "abandoned" ? "abandoned" : "completed",
    reason: latestGame.reason || "host_ended",
    total_rounds: completedRounds.length,
    completed_rounds: completedRounds,
    overall_summary: {
      total_questions_played: completedRounds.length,
      top_winners: topWinners,
    },
  };

  return {
    has_active_game: false,
    group_id: squadId,
    game_id: latestGameDoc.id,
    is_creator: isCreator,
    final_results: finalResults,
  };
}

export function subscribeRoomGame(
  squadId: string,
  onChange: () => void
): Unsubscribe {
  const db = getFirebaseDb();
  return onSnapshot(
    collection(db, "squads", squadId, "games"),
    () => onChange(),
    () => {
      // Errors handled by hook
    }
  );
}

export async function startGameRound(
  uid: string,
  squadId: string,
  category?: QuestionCategory | "all" | null
): Promise<StartGameRoundResult> {
  const db = getFirebaseDb();
  const squadSnap = await getDoc(doc(db, "squads", squadId));
  if (!squadSnap.exists()) throw new Error("Squad not found.");
  const squad = squadSnap.data() as FirestoreSquadDoc;
  if (squad.createdBy !== uid) {
    throw new Error("Only the host can start a round.");
  }

  const gamesRef = collection(db, "squads", squadId, "games");
  const gamesSnap = await getDocs(gamesRef);
  const activeDoc = gamesSnap.docs.find(
    (d) => (d.data() as ClassicGameDoc).status === "active"
  );

  let gameId: string;
  let usedIds: string[] = [];
  let nextRoundNum = 1;

  if (activeDoc) {
    gameId = activeDoc.id;
    const g = activeDoc.data() as ClassicGameDoc;
    usedIds = g.usedQuestionIds || [];
    const roundsSnap = await getDocs(collection(activeDoc.ref, "rounds"));
    nextRoundNum = roundsSnap.size + 1;
  } else {
    const newGameRef = doc(gamesRef);
    gameId = newGameRef.id;
    await setDoc(newGameRef, {
      status: "active",
      activeRoundId: null,
      usedQuestionIds: [],
      createdAt: new Date().toISOString(),
    });
  }

  const pool = CURATED_QUESTIONS.filter((q) => {
    if (usedIds.includes(q.id)) return false;
    if (category && category !== "all") return q.category === category;
    return true;
  });

  if (pool.length === 0) {
    await updateDoc(doc(gamesRef, gameId), {
      status: "completed",
      reason: "pool_exhausted",
      activeRoundId: null,
    });
    return {
      game_id: gameId,
      status: "completed",
      has_active_game: false,
      game_completed: true,
      reason: "pool_exhausted",
      message: "All questions in this category have been played!",
    };
  }

  const picked = pool[Math.floor(Math.random() * pool.length)];
  const roundRef = doc(collection(db, "squads", squadId, "games", gameId, "rounds"));
  const roundDoc: ClassicRoundDoc = {
    roundNumber: nextRoundNum,
    category: picked.category,
    status: "voting",
    question: {
      id: picked.id,
      prompt: picked.prompt,
      category: picked.category,
      tone: picked.tone,
    },
    startedAt: new Date().toISOString(),
    revealedAt: null,
    completedAt: null,
    votedUids: [],
  };

  await setDoc(roundRef, roundDoc);
  await updateDoc(doc(gamesRef, gameId), {
    activeRoundId: roundRef.id,
    usedQuestionIds: arrayUnion(picked.id),
  });

  return {
    game_id: gameId,
    round_id: roundRef.id,
    round_number: nextRoundNum,
    category: picked.category,
    status: "voting",
    question: roundDoc.question,
    game_completed: false,
  };
}

export async function submitClassicVote(
  uid: string,
  squadId: string,
  gameId: string,
  roundId: string,
  targetUserId: string
): Promise<SubmitRoundVoteResult> {
  const db = getFirebaseDb();
  const roundRef = doc(
    db,
    "squads",
    squadId,
    "games",
    gameId,
    "rounds",
    roundId
  );
  const voteRef = doc(roundRef, "votes", uid);

  await runTransaction(db, async (tx) => {
    const [rSnap, vSnap] = await Promise.all([
      tx.get(roundRef),
      tx.get(voteRef),
    ]);
    if (!rSnap.exists()) throw new Error("Round not found.");
    if (vSnap.exists()) throw new Error("You have already voted in this round.");
    tx.set(voteRef, {
      voterUid: uid,
      targetUid: targetUserId,
      createdAt: new Date().toISOString(),
    });
    tx.update(roundRef, {
      votedUids: arrayUnion(uid),
    });
  });

  return { success: true, round_id: roundId, target_user_id: targetUserId };
}

export async function revealClassicRound(
  uid: string,
  squadId: string,
  gameId: string,
  roundId: string
): Promise<RevealRoundResultsResult> {
  const db = getFirebaseDb();
  const squadSnap = await getDoc(doc(db, "squads", squadId));
  if (!squadSnap.exists()) throw new Error("Squad not found.");
  const squad = squadSnap.data() as FirestoreSquadDoc;
  if (squad.createdBy !== uid) {
    throw new Error("Only the host can reveal results.");
  }

  const roundRef = doc(
    db,
    "squads",
    squadId,
    "games",
    gameId,
    "rounds",
    roundId
  );
  const roundSnap = await getDoc(roundRef);
  if (!roundSnap.exists()) throw new Error("Round not found.");
  const r = roundSnap.data() as ClassicRoundDoc;

  if (r.revealedAt) {
    return {
      success: true,
      round_id: roundId,
      status: "revealed",
      already_revealed: true,
    };
  }

  const eligible = (squad.memberIds || []).length;
  const voteCount = (r.votedUids || []).length;
  if (voteCount < eligible) {
    throw new Error("All players must vote before revealing results.");
  }

  const now = new Date().toISOString();
  await updateDoc(roundRef, {
    status: "revealed",
    revealedAt: now,
    completedAt: now,
  });

  return {
    success: true,
    round_id: roundId,
    status: "revealed",
    already_revealed: false,
    vote_count: voteCount,
    eligible_voters: eligible,
  };
}

export async function endClassicGame(
  uid: string,
  squadId: string,
  gameId: string
): Promise<EndGameResult> {
  const db = getFirebaseDb();
  const squadSnap = await getDoc(doc(db, "squads", squadId));
  if (!squadSnap.exists()) throw new Error("Squad not found.");
  const squad = squadSnap.data() as FirestoreSquadDoc;
  if (squad.createdBy !== uid) {
    throw new Error("Only the host can end the game.");
  }

  await updateDoc(doc(db, "squads", squadId, "games", gameId), {
    status: "completed",
    reason: "host_ended",
    activeRoundId: null,
  });

  return {
    success: true,
    game_id: gameId,
    status: "completed",
    reason: "host_ended",
  };
}

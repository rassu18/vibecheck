export interface QuestionVoteInput {
  voterUid: string;
  targetUid: string;
}

export interface PlayerQuestionPoints {
  spotlightPoints: number;
  majorityBonus: number;
  crowdReaderPoints: number;
  totalPoints: number;
  votesReceived: number;
}

export interface RoundLeaderboardEntry {
  user_id: string;
  display_name: string;
  avatar_key: string;
  avatar_emoji?: string;
  avatar_color?: string;
  total_points: number;
  round_points?: number;
  spotlight_points: number;
  crowd_reader_points: number;
  majority_crowns: number;
  rank: number;
}

/**
 * Computes per-question Dual-Reward points:
 * - Spotlight: +50 per vote received + +50 Majority Crown bonus for top-voted player(s).
 * - Crowd-Reader: +100 for every voter who picked a top-voted player.
 */
export function calculateQuestionPoints(
  votes: QuestionVoteInput[]
): Record<string, PlayerQuestionPoints> {
  const result: Record<string, PlayerQuestionPoints> = {};
  if (votes.length === 0) return result;

  const votesReceived: Record<string, number> = {};
  for (const v of votes) {
    if (!v.targetUid) continue;
    votesReceived[v.targetUid] = (votesReceived[v.targetUid] || 0) + 1;
  }

  const counts = Object.values(votesReceived);
  if (counts.length === 0) return result;
  const maxVotes = Math.max(...counts);
  if (maxVotes <= 0) return result;

  const ensureEntry = (uid: string): PlayerQuestionPoints => {
    if (!result[uid]) {
      result[uid] = {
        spotlightPoints: 0,
        majorityBonus: 0,
        crowdReaderPoints: 0,
        totalPoints: 0,
        votesReceived: 0,
      };
    }
    return result[uid];
  };

  // Spotlight + Majority Crown
  for (const [targetUid, count] of Object.entries(votesReceived)) {
    const entry = ensureEntry(targetUid);
    entry.votesReceived = count;
    entry.spotlightPoints += count * 50;
    if (count === maxVotes) {
      entry.majorityBonus += 50;
    }
    entry.totalPoints =
      entry.spotlightPoints + entry.majorityBonus + entry.crowdReaderPoints;
  }

  // Crowd-Reader
  for (const v of votes) {
    if (v.voterUid && (votesReceived[v.targetUid] || 0) === maxVotes) {
      const entry = ensureEntry(v.voterUid);
      entry.crowdReaderPoints += 100;
      entry.totalPoints =
        entry.spotlightPoints + entry.majorityBonus + entry.crowdReaderPoints;
    }
  }

  return result;
}

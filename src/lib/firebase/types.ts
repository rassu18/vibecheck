import type { SquadRegion } from "@/lib/region";
import type { RoundLeaderboardEntry } from "@/lib/firebase/points";

export type { SquadRegion, RoundLeaderboardEntry };

export interface AuthUser {
  uid: string;
  isAnonymous: boolean;
}

export interface CreateGroupSecureResult {
  group_id: string;
  name: string;
  invite_token: string;
  invite_code?: string;
  region?: SquadRegion;
  role: 'creator';
}

export type PreviewGroupInviteResult =
  | {
      is_valid: true;
      group_id: string;
      group_name: string;
      member_count: number;
    }
  | {
      is_valid: false;
      message: string;
    };

export interface JoinGroupViaInviteResult {
  group_id: string;
  group_name: string;
  role: 'creator' | 'member';
  already_member: boolean;
}

export interface RotateGroupInviteTokenResult {
  group_id: string;
  new_invite_token: string;
}

export type QuestionCategory =
  | 'everyday'
  | 'hobbies'
  | 'food'
  | 'travel'
  | 'entertainment'
  | 'gaming'
  | 'sports';

export type QuestionTone = 'playful' | 'absurd' | 'lighthearted' | 'thoughtful';

export type StartGameRoundResult =
  | {
      game_id: string;
      round_id: string;
      round_number: number;
      category: QuestionCategory;
      status: 'voting';
      question: {
        id: string;
        prompt: string;
        category: QuestionCategory;
        tone: QuestionTone;
      };
      game_completed?: false;
    }
  | {
      game_id: string;
      status: 'completed';
      has_active_game: false;
      game_completed: true;
      reason: 'pool_exhausted';
      message: string;
      round_id?: never;
    };

export interface SubmitRoundVoteResult {
  success: true;
  round_id: string;
  target_user_id: string;
}

export interface RevealRoundResultsResult {
  success: true;
  round_id: string;
  status: 'revealed';
  already_revealed: boolean;
  vote_count?: number;
  eligible_voters?: number;
}

export interface GameParticipantState {
  user_id: string;
  display_name: string;
  avatar_key: string;
  role: 'creator' | 'member';
  is_current_user: boolean;
  has_voted: boolean;
}

export interface VoteTallyVoter {
  voter_id: string;
  display_name: string;
  avatar_key: string;
}

export interface RoundVoteTally {
  target_user_id: string;
  display_name: string;
  avatar_key: string;
  vote_count: number;
  voters: VoteTallyVoter[];
}

export interface RoundWinner {
  target_user_id: string;
  display_name: string;
  avatar_key: string;
  vote_count: number;
}

export interface ActiveRoundState {
  id: string;
  round_number: number;
  category: QuestionCategory;
  status: 'voting' | 'revealed' | 'completed';
  vote_count: number;
  started_at: string;
  revealed_at: string | null;
  completed_at: string | null;
  question: {
    id: string;
    prompt: string;
    category: QuestionCategory;
    tone: QuestionTone;
  };
  participants: GameParticipantState[];
  my_vote_target_id: string | null;
  results: RoundVoteTally[] | null;
  winners: RoundWinner[];
}

export interface FinalRoundSummary {
  round_id: string;
  round_number: number;
  category: QuestionCategory;
  revealed_at: string;
  vote_count: number;
  question: {
    id: string;
    prompt: string;
    category: QuestionCategory;
    tone: QuestionTone;
  };
  results: RoundVoteTally[];
  winners: RoundWinner[];
}

export interface FinalTopWinner {
  user_id: string;
  display_name: string;
  avatar_key: string;
  rounds_won: number;
}

export interface GameFinalResults {
  game_id: string;
  status: 'completed' | 'abandoned';
  reason: 'pool_exhausted' | 'host_ended';
  total_rounds: number;
  completed_rounds: FinalRoundSummary[];
  overall_summary: {
    total_questions_played: number;
    top_winners: FinalTopWinner[];
  };
}

export interface EndGameResult {
  success: boolean;
  game_id?: string;
  status?: 'completed' | 'abandoned';
  reason?: 'host_ended';
  already_ended?: boolean;
  message?: string;
}

export type GetRoomGameStateResult =
  | {
      has_active_game: false;
      group_id: string;
      game_id?: string;
      is_creator: boolean;
      final_results?: GameFinalResults | null;
    }
  | {
      has_active_game: true;
      game_id: string;
      is_creator: boolean;
      round: ActiveRoundState | null;
      final_results?: null;
    };

// ============================================================================
// VibeCheck: Squad Polls (Daily Drop, Economy & Reveals Types)
// ============================================================================

export interface DailyDropCandidate {
  user_id: string;
  display_name: string;
  avatar_key: string;
}

export interface DailyDropRevealedVoter {
  voter_id: string;
  display_name: string;
  avatar_key: string;
  revealed_at: string;
}

export interface DailyDropAnonymousTally {
  target_user_id: string;
  display_name: string;
  avatar_key: string;
  vote_count: number;
  percentage: number;
}

export type SquadGameStatus = 'lobby' | 'playing' | 'results';

export interface DailyDropRound {
  round_id: string;
  question_index: number;
  category: QuestionCategory;
  prompt: string;
  tone: QuestionTone;
  my_vote_target_id: string | null;
  has_voted: boolean;
  voted_count?: number;
  pending_voter_names?: string[];
  candidates: DailyDropCandidate[];
  my_votes_received_count: number;
  unrevealed_voters_count: number;
  revealed_voters: DailyDropRevealedVoter[];
  results: DailyDropAnonymousTally[] | null;
}

export interface GetOrCreateDailyDropResult {
  drop_id: string;
  drop_date: string;
  group_id: string;
  group_name: string;
  invite_code: string;
  invite_token: string;
  region?: SquadRegion;
  game_status?: SquadGameStatus;
  current_question_index?: number;
  question_revealed?: boolean;
  question_started_at?: number | null;
  active_member_ids?: string[];
  is_late_joiner?: boolean;
  is_creator?: boolean;
  host_name?: string;
  round_number?: number;
  total_rounds?: number;
  match_scores?: Record<string, number>;
  round_leaderboard?: RoundLeaderboardEntry[];
  my_round_points?: number;
  group_streak: number;
  member_count: number;
  is_solo_demo: boolean;
  total_questions: number;
  completed_count: number;
  has_completed_drop: boolean;
  waiting_for_count: number;
  my_coins: number;
  my_current_streak: number;
  my_longest_streak: number;
  rounds: DailyDropRound[];
}

export interface SubmitDailyVoteResult {
  success: boolean;
  round_id: string;
  target_user_id: string;
  drop_completed: boolean;
  coins_awarded: number;
  new_coins: number;
  current_streak: number;
}

export interface RevealMyVoterResult {
  success: boolean;
  round_id: string;
  coins_remaining: number;
  voter: {
    voter_id: string;
    display_name: string;
    avatar_key: string;
  };
}

export interface SquadLeaderboardEntry {
  user_id: string;
  display_name: string;
  avatar_key: string;
  is_current_user: boolean;
  weekly_votes_received: number;
  current_streak: number;
  longest_streak: number;
  is_weekly_mvp: boolean;
  has_completed_today: boolean;
  can_nudge: boolean;
  nudged_today: boolean;
}

export interface GetSquadLeaderboardResult {
  group_id: string;
  entries: SquadLeaderboardEntry[];
}

export interface NudgeSquadMemberResult {
  success: boolean;
  target_user_id: string;
  nudged_at: string;
}

export interface SimulateNewDayResult {
  success: boolean;
  group_id: string;
  message: string;
}

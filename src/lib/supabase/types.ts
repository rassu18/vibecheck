export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface CreateGroupSecureResult {
  group_id: string;
  name: string;
  invite_token: string;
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

export interface DailyDropRound {
  round_id: string;
  question_index: number;
  category: QuestionCategory;
  prompt: string;
  tone: QuestionTone;
  my_vote_target_id: string | null;
  has_voted: boolean;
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

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_key: string;
          is_anonymous: boolean;
          coins?: number;
          current_streak?: number;
          longest_streak?: number;
          last_voted_date?: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          avatar_key?: string;
          is_anonymous?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          avatar_key?: string;
          is_anonymous?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      groups: {
        Row: {
          id: string;
          name: string;
          creator_id: string;
          invite_token: string;
          invite_code?: string;
          group_streak?: number;
          last_streak_date?: string | null;
          invite_enabled: boolean;
          status: 'active' | 'archived' | 'closed';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          creator_id: string;
          invite_token: string;
          invite_enabled?: boolean;
          status?: 'active' | 'archived' | 'closed';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          creator_id?: string;
          invite_token?: string;
          invite_enabled?: boolean;
          status?: 'active' | 'archived' | 'closed';
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "groups_creator_id_fkey";
            columns: ["creator_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      group_members: {
        Row: {
          id: string;
          group_id: string;
          user_id: string;
          role: 'creator' | 'member';
          last_nudged_at?: string | null;
          joined_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          user_id: string;
          role?: 'creator' | 'member';
          joined_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          user_id?: string;
          role?: 'creator' | 'member';
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "group_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      question_library: {
        Row: {
          id: string;
          prompt: string;
          game_type: 'most_likely_to';
          category: QuestionCategory;
          tone: QuestionTone;
          language: string;
          locale: string;
          age_suitability: 'all_ages' | 'teen' | 'mature_17_plus';
          tags: string[];
          review_status: 'pending_review' | 'approved' | 'rejected';
          reviewed_at: string | null;
          reviewer_notes: string | null;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          prompt: string;
          game_type?: 'most_likely_to';
          category: QuestionCategory;
          tone?: QuestionTone;
          language?: string;
          locale?: string;
          age_suitability?: 'all_ages' | 'teen' | 'mature_17_plus';
          tags?: string[];
          review_status?: 'pending_review' | 'approved' | 'rejected';
          reviewed_at?: string | null;
          reviewer_notes?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          prompt?: string;
          game_type?: 'most_likely_to';
          category?: QuestionCategory;
          tone?: QuestionTone;
          language?: string;
          locale?: string;
          age_suitability?: 'all_ages' | 'teen' | 'mature_17_plus';
          tags?: string[];
          review_status?: 'pending_review' | 'approved' | 'rejected';
          reviewed_at?: string | null;
          reviewer_notes?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      games: {
        Row: {
          id: string;
          group_id: string;
          status: 'in_progress' | 'completed' | 'abandoned';
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          status?: 'in_progress' | 'completed' | 'abandoned';
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          status?: 'in_progress' | 'completed' | 'abandoned';
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "games_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "games_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      game_rounds: {
        Row: {
          id: string;
          game_id: string;
          group_id: string;
          round_number: number;
          question_id: string;
          category: QuestionCategory;
          status: 'voting' | 'revealed' | 'completed';
          vote_count: number;
          started_at: string;
          revealed_at: string | null;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          game_id: string;
          group_id: string;
          round_number: number;
          question_id: string;
          category: QuestionCategory;
          status?: 'voting' | 'revealed' | 'completed';
          vote_count?: number;
          started_at?: string;
          revealed_at?: string | null;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          game_id?: string;
          group_id?: string;
          round_number?: number;
          question_id?: string;
          category?: QuestionCategory;
          status?: 'voting' | 'revealed' | 'completed';
          vote_count?: number;
          started_at?: string;
          revealed_at?: string | null;
          completed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "game_rounds_game_id_fkey";
            columns: ["game_id"];
            isOneToOne: false;
            referencedRelation: "games";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "game_rounds_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "game_rounds_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "question_library";
            referencedColumns: ["id"];
          }
        ];
      };
      round_votes: {
        Row: {
          id: string;
          round_id: string;
          group_id: string;
          voter_id: string;
          target_user_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          round_id: string;
          group_id: string;
          voter_id: string;
          target_user_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          round_id?: string;
          group_id?: string;
          voter_id?: string;
          target_user_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "round_votes_round_id_fkey";
            columns: ["round_id"];
            isOneToOne: false;
            referencedRelation: "game_rounds";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "round_votes_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "round_votes_voter_id_fkey";
            columns: ["voter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "round_votes_target_user_id_fkey";
            columns: ["target_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_group_secure: {
        Args: { p_name: string };
        Returns: CreateGroupSecureResult;
      };
      preview_group_invite: {
        Args: { p_invite_token: string };
        Returns: PreviewGroupInviteResult;
      };
      join_group_via_invite: {
        Args: { p_invite_token: string };
        Returns: JoinGroupViaInviteResult;
      };
      rotate_group_invite_token: {
        Args: { p_group_id: string };
        Returns: RotateGroupInviteTokenResult;
      };
      is_group_member: {
        Args: { p_group_id: string };
        Returns: boolean;
      };
      share_common_group: {
        Args: { p_other_user_id: string };
        Returns: boolean;
      };
      is_group_creator: {
        Args: { p_group_id: string };
        Returns: boolean;
      };
      generate_secure_token: {
        Args: { p_length?: number };
        Returns: string;
      };
      start_game_round: {
        Args: {
          p_group_id: string;
          p_category?: string | null;
        };
        Returns: StartGameRoundResult;
      };
      submit_round_vote: {
        Args: {
          p_round_id: string;
          p_target_user_id: string;
        };
        Returns: SubmitRoundVoteResult;
      };
      reveal_round_results: {
        Args: {
          p_round_id: string;
        };
        Returns: RevealRoundResultsResult;
      };
      get_room_game_state: {
        Args: {
          p_group_id: string;
        };
        Returns: GetRoomGameStateResult;
      };
      end_game: {
        Args: {
          p_group_id: string;
        };
        Returns: EndGameResult;
      };
      get_or_create_daily_drop: {
        Args: {
          p_group_id: string;
        };
        Returns: GetOrCreateDailyDropResult;
      };
      submit_daily_vote: {
        Args: {
          p_round_id: string;
          p_target_user_id: string;
        };
        Returns: SubmitDailyVoteResult;
      };
      reveal_my_voter: {
        Args: {
          p_round_id: string;
        };
        Returns: RevealMyVoterResult;
      };
      get_squad_leaderboard: {
        Args: {
          p_group_id: string;
        };
        Returns: GetSquadLeaderboardResult;
      };
      nudge_squad_member: {
        Args: {
          p_group_id: string;
          p_target_user_id: string;
        };
        Returns: NudgeSquadMemberResult;
      };
      simulate_new_day: {
        Args: {
          p_group_id: string;
        };
        Returns: SimulateNewDayResult;
      };
    };
  };
};

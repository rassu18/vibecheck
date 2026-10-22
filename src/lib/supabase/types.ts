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

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_key: string;
          is_anonymous: boolean;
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
          category: 'everyday' | 'hobbies' | 'food' | 'travel' | 'entertainment' | 'gaming' | 'sports';
          tone: 'playful' | 'absurd' | 'lighthearted' | 'thoughtful';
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
          category: 'everyday' | 'hobbies' | 'food' | 'travel' | 'entertainment' | 'gaming' | 'sports';
          tone?: 'playful' | 'absurd' | 'lighthearted' | 'thoughtful';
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
          category?: 'everyday' | 'hobbies' | 'food' | 'travel' | 'entertainment' | 'gaming' | 'sports';
          tone?: 'playful' | 'absurd' | 'lighthearted' | 'thoughtful';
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
    };
  };
};

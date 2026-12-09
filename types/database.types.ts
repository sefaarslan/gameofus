export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      categories: {
        Row: {
          created_at: string
          id: string
          is_premium: boolean
          locale: string
          min_age: number
          min_tier: string
          name: string
          relationship_types: string[]
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_premium?: boolean
          locale?: string
          min_age?: number
          min_tier?: string
          name: string
          relationship_types?: string[]
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_premium?: boolean
          locale?: string
          min_age?: number
          min_tier?: string
          name?: string
          relationship_types?: string[]
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      credit_transactions: {
        Row: {
          balance_after: number
          created_at: string
          delta: number
          id: string
          reason: string
          ref_id: string | null
          user_id: string
        }
        Insert: {
          balance_after: number
          created_at?: string
          delta: number
          id?: string
          reason: string
          ref_id?: string | null
          user_id: string
        }
        Update: {
          balance_after?: number
          created_at?: string
          delta?: number
          id?: string
          reason?: string
          ref_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      answers: {
        Row: {
          answer_value: Json
          created_at: string
          id: string
          locked_at: string | null
          participant_id: string
          question_id: string
          room_id: string
          shown_value: Json | null
        }
        Insert: {
          answer_value: Json
          created_at?: string
          id?: string
          locked_at?: string | null
          participant_id: string
          question_id: string
          room_id: string
          shown_value?: Json | null
        }
        Update: {
          answer_value?: Json
          created_at?: string
          id?: string
          locked_at?: string | null
          participant_id?: string
          question_id?: string
          room_id?: string
          shown_value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "answers_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          comment: string | null
          created_at: string
          game: string | null
          game_mode: string | null
          id: string
          locale: string | null
          participant_id: string | null
          platform: string
          rating: number
          relationship_type: string | null
          room_id: string | null
          solo_session_id: string | null
          updated_at: string
          wants_ai: string | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          game?: string | null
          game_mode?: string | null
          id?: string
          locale?: string | null
          participant_id?: string | null
          platform?: string
          rating: number
          relationship_type?: string | null
          room_id?: string | null
          solo_session_id?: string | null
          updated_at?: string
          wants_ai?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          game?: string | null
          game_mode?: string | null
          id?: string
          locale?: string | null
          participant_id?: string | null
          platform?: string
          rating?: number
          relationship_type?: string | null
          room_id?: string | null
          solo_session_id?: string | null
          updated_at?: string
          wants_ai?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      solo_scenarios: {
        Row: {
          created_at: string
          game: string
          id: string
          insight_tag: string
          is_active: boolean
          locale: string
          pack_key: string | null
          pack_position: number | null
          scenario_key: string
          scenario_text: string
          translation_group_id: string
        }
        Insert: {
          created_at?: string
          game?: string
          id?: string
          insight_tag: string
          is_active?: boolean
          locale: string
          pack_key?: string | null
          pack_position?: number | null
          scenario_key: string
          scenario_text: string
          translation_group_id: string
        }
        Update: {
          created_at?: string
          game?: string
          id?: string
          insight_tag?: string
          is_active?: boolean
          locale?: string
          pack_key?: string | null
          pack_position?: number | null
          scenario_key?: string
          scenario_text?: string
          translation_group_id?: string
        }
        Relationships: []
      }
      solo_sessions: {
        Row: {
          ai_analysis: string | null
          answers: Json | null
          coins_awarded: number
          completed_at: string | null
          created_at: string
          hidden_at: string | null
          game: string
          id: string
          locale: string
          pack_key: string | null
          platform: string
          scenario_ids: string[]
          set_date: string | null
          status: string
          token_hash: string
          user_id: string | null
        }
        Insert: {
          ai_analysis?: string | null
          answers?: Json | null
          coins_awarded?: number
          completed_at?: string | null
          created_at?: string
          hidden_at?: string | null
          game?: string
          id?: string
          locale: string
          pack_key?: string | null
          platform?: string
          scenario_ids: string[]
          set_date?: string | null
          status?: string
          token_hash: string
          user_id?: string | null
        }
        Update: {
          ai_analysis?: string | null
          answers?: Json | null
          coins_awarded?: number
          completed_at?: string | null
          created_at?: string
          hidden_at?: string | null
          game?: string
          id?: string
          locale?: string
          pack_key?: string | null
          platform?: string
          scenario_ids?: string[]
          set_date?: string | null
          status?: string
          token_hash?: string
          user_id?: string | null
        }
        Relationships: []
      }
      solo_daily_sets: {
        Row: {
          category: string
          created_at: string
          pack_key: string
          set_date: string
        }
        Insert: {
          category: string
          created_at?: string
          pack_key: string
          set_date: string
        }
        Update: {
          category?: string
          created_at?: string
          pack_key?: string
          set_date?: string
        }
        Relationships: []
      }
      participants: {
        Row: {
          ai_consent_at: string | null
          ai_consent_version: string | null
          completed_at: string | null
          birth_date: string | null
          created_at: string
          hidden_at: string | null
          display_name: string | null
          gender: string | null
          id: string
          last_seen_at: string | null
          role: Database["public"]["Enums"]["participant_role"]
          room_id: string
          status: Database["public"]["Enums"]["participant_status"]
          token_hash: string
          user_id: string | null
        }
        Insert: {
          ai_consent_at?: string | null
          ai_consent_version?: string | null
          birth_date?: string | null
          completed_at?: string | null
          created_at?: string
          hidden_at?: string | null
          display_name?: string | null
          gender?: string | null
          id?: string
          last_seen_at?: string | null
          role: Database["public"]["Enums"]["participant_role"]
          room_id: string
          status?: Database["public"]["Enums"]["participant_status"]
          token_hash: string
          user_id?: string | null
        }
        Update: {
          ai_consent_at?: string | null
          ai_consent_version?: string | null
          birth_date?: string | null
          completed_at?: string | null
          created_at?: string
          hidden_at?: string | null
          display_name?: string | null
          gender?: string | null
          id?: string
          last_seen_at?: string | null
          role?: Database["public"]["Enums"]["participant_role"]
          room_id?: string
          status?: Database["public"]["Enums"]["participant_status"]
          token_hash?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "participants_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          provider: string
          provider_event_id: string
          room_id: string | null
          status: Database["public"]["Enums"]["payment_status"]
          user_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          provider?: string
          provider_event_id: string
          room_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          user_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          provider?: string
          provider_event_id?: string
          room_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      predictions: {
        Row: {
          bluff_call: string | null
          confidence_level: Database["public"]["Enums"]["confidence_level"]
          confidence_multiplier: number
          created_at: string
          id: string
          locked_at: string | null
          predicted_value: Json
          predictor_participant_id: string
          question_id: string
          room_id: string
          target_participant_id: string
        }
        Insert: {
          bluff_call?: string | null
          confidence_level?: Database["public"]["Enums"]["confidence_level"]
          confidence_multiplier?: number
          created_at?: string
          id?: string
          locked_at?: string | null
          predicted_value: Json
          predictor_participant_id: string
          question_id: string
          room_id: string
          target_participant_id: string
        }
        Update: {
          bluff_call?: string | null
          confidence_level?: Database["public"]["Enums"]["confidence_level"]
          confidence_multiplier?: number
          created_at?: string
          id?: string
          locked_at?: string | null
          predicted_value?: Json
          predictor_participant_id?: string
          question_id?: string
          room_id?: string
          target_participant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "predictions_predictor_participant_id_fkey"
            columns: ["predictor_participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "predictions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "predictions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "predictions_target_participant_id_fkey"
            columns: ["target_participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
        ]
      }
      question_options: {
        Row: {
          id: string
          option_text: string
          question_id: string
          sort_order: number
        }
        Insert: {
          id?: string
          option_text: string
          question_id: string
          sort_order: number
        }
        Update: {
          id?: string
          option_text?: string
          question_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          category_id: string | null
          created_at: string
          id: string
          insight_tag: string | null
          is_active: boolean
          locale: string
          mode: Database["public"]["Enums"]["game_mode"]
          question_text: string
          translation_group_id: string | null
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          id?: string
          insight_tag?: string | null
          is_active?: boolean
          locale?: string
          mode?: Database["public"]["Enums"]["game_mode"]
          question_text: string
          translation_group_id?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          id?: string
          insight_tag?: string | null
          is_active?: boolean
          locale?: string
          mode?: Database["public"]["Enums"]["game_mode"]
          question_text?: string
          translation_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          action: string
          count: number
          created_at: string
          id: string
          key: string
          window_start: string
        }
        Insert: {
          action: string
          count?: number
          created_at?: string
          id?: string
          key: string
          window_start?: string
        }
        Update: {
          action?: string
          count?: number
          created_at?: string
          id?: string
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      results: {
        Row: {
          created_at: string
          details_json: Json
          id: string
          reading_score: number
          room_id: string
          ai_commentary: string | null
        }
        Insert: {
          created_at?: string
          details_json?: Json
          id?: string
          reading_score: number
          room_id: string
          ai_commentary?: string | null
        }
        Update: {
          created_at?: string
          details_json?: Json
          id?: string
          reading_score?: number
          room_id?: string
          ai_commentary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "results_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: true
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_questions: {
        Row: {
          id: string
          question_id: string
          room_id: string
          round_order: number
        }
        Insert: {
          id?: string
          question_id: string
          room_id: string
          round_order: number
        }
        Update: {
          id?: string
          question_id?: string
          room_id?: string
          round_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "room_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_questions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          category_id: string | null
          created_at: string
          expires_at: string
          game_mode: Database["public"]["Enums"]["game_mode"]
          id: string
          join_locked: boolean
          locale: string
          max_participants: number
          owner_id: string | null
          question_count: number
          relationship_type: string | null
          room_code: string
          status: Database["public"]["Enums"]["room_status"]
          user_id: string | null
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          expires_at: string
          game_mode?: Database["public"]["Enums"]["game_mode"]
          id?: string
          join_locked?: boolean
          locale?: string
          max_participants?: number
          owner_id?: string | null
          question_count: number
          relationship_type?: string | null
          room_code: string
          status?: Database["public"]["Enums"]["room_status"]
          user_id?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          expires_at?: string
          game_mode?: Database["public"]["Enums"]["game_mode"]
          id?: string
          join_locked?: boolean
          locale?: string
          max_participants?: number
          owner_id?: string | null
          question_count?: number
          relationship_type?: string | null
          room_code?: string
          status?: Database["public"]["Enums"]["room_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rooms_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rooms_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string
          email: string | null
          id: string
          is_premium: boolean
          room_credits: number
          tier: string
          birth_date: string | null
          ai_consent_at: string | null
          ai_consent_version: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          is_premium?: boolean
          room_credits?: number
          tier?: string
          birth_date?: string | null
          ai_consent_at?: string | null
          ai_consent_version?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          is_premium?: boolean
          room_credits?: number
          tier?: string
          birth_date?: string | null
          ai_consent_at?: string | null
          ai_consent_version?: string | null
        }
        Relationships: []
      }
      ai_commentaries: {
        Row: {
          attempt: number
          completion_tokens: number | null
          consent_version: string
          content: Json | null
          created_at: string
          hidden_at: string | null
          error_kind: string | null
          id: string
          locale: string
          model: string | null
          prompt_tokens: number | null
          prompt_version: string | null
          purchased_by: string
          room_id: string
          status: string
          updated_at: string
        }
        Insert: {
          attempt: number
          completion_tokens?: number | null
          consent_version: string
          content?: Json | null
          created_at?: string
          hidden_at?: string | null
          error_kind?: string | null
          id?: string
          locale: string
          model?: string | null
          prompt_tokens?: number | null
          prompt_version?: string | null
          purchased_by: string
          room_id: string
          status: string
          updated_at?: string
        }
        Update: {
          attempt?: number
          completion_tokens?: number | null
          consent_version?: string
          content?: Json | null
          created_at?: string
          hidden_at?: string | null
          error_kind?: string | null
          id?: string
          locale?: string
          model?: string | null
          prompt_tokens?: number | null
          prompt_version?: string | null
          purchased_by?: string
          room_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_solo_analyses: {
        Row: {
          attempt: number
          completion_tokens: number | null
          consent_version: string
          content: Json | null
          created_at: string
          hidden_at: string | null
          error_kind: string | null
          game: string
          id: string
          locale: string
          model: string | null
          prompt_tokens: number | null
          prompt_version: string | null
          purchased_by: string
          session_id: string
          status: string
          updated_at: string
        }
        Insert: {
          attempt: number
          completion_tokens?: number | null
          consent_version: string
          content?: Json | null
          created_at?: string
          hidden_at?: string | null
          error_kind?: string | null
          game: string
          id?: string
          locale: string
          model?: string | null
          prompt_tokens?: number | null
          prompt_version?: string | null
          purchased_by: string
          session_id: string
          status: string
          updated_at?: string
        }
        Update: {
          attempt?: number
          completion_tokens?: number | null
          consent_version?: string
          content?: Json | null
          created_at?: string
          hidden_at?: string | null
          error_kind?: string | null
          game?: string
          id?: string
          locale?: string
          model?: string | null
          prompt_tokens?: number | null
          prompt_version?: string | null
          purchased_by?: string
          session_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_usage_daily: {
        Row: { day: string; failures: number; provider: string; requests: number; tokens: number }
        Insert: { day: string; failures?: number; provider: string; requests?: number; tokens?: number }
        Update: { day?: string; failures?: number; provider?: string; requests?: number; tokens?: number }
        Relationships: []
      }
      ad_reward_verifications: {
        Row: {
          ad_network: string | null
          ad_unit: string
          consumed_at: string | null
          ref_id: string
          reward_amount: number | null
          transaction_id: string
          user_id: string
          verified_at: string
        }
        Insert: {
          ad_network?: string | null
          ad_unit: string
          consumed_at?: string | null
          ref_id: string
          reward_amount?: number | null
          transaction_id: string
          user_id: string
          verified_at?: string
        }
        Update: {
          ad_network?: string | null
          ad_unit?: string
          consumed_at?: string | null
          ref_id?: string
          reward_amount?: number | null
          transaction_id?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      purchases: {
        Row: {
          amount: number | null
          created_at: string
          currency: string
          id: string
          product_type: string
          provider: string
          provider_transaction_id: string
          status: string
          user_id: string | null
          coins_granted: number
          product_id: string | null
          restored_at: string | null
          sandbox: boolean
          tier_granted: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          currency?: string
          id?: string
          product_type: string
          provider: string
          provider_transaction_id: string
          status?: string
          user_id?: string | null
          coins_granted?: number
          product_id?: string | null
          restored_at?: string | null
          sandbox?: boolean
          tier_granted?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          currency?: string
          id?: string
          product_type?: string
          provider?: string
          provider_transaction_id?: string
          status?: string
          user_id?: string | null
          coins_granted?: number
          product_id?: string | null
          restored_at?: string | null
          sandbox?: boolean
          tier_granted?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cleanup_expired_data: {
        Args: { p_batch?: number; p_rate_days?: number; p_room_days?: number; p_solo_days?: number; p_user_days?: number }
        Returns: { rate_deleted: number; rooms_deleted: number; solo_deleted: number }[]
      }
      delete_user_account: {
        Args: { p_user: string }
        Returns: undefined
      }
      ai_commentary_begin: {
        Args: { p_consent: string; p_locale: string; p_room: string; p_user: string }
        Returns: { attempt: number; id: string }[]
      }
      ai_solo_begin: {
        Args: { p_consent: string; p_game: string; p_locale: string; p_session: string; p_user: string }
        Returns: { attempt: number; id: string }[]
      }
      ai_usage_add: {
        Args: { p_failures: number; p_provider: string; p_requests: number; p_tokens: number }
        Returns: undefined
      }
      submit_bluff_calls: {
        Args: { p_caller: string; p_calls: Json; p_room: string }
        Returns: number
      }
      apply_coins: {
        Args: { p_delta: number; p_reason: string; p_ref?: string; p_user: string }
        Returns: { applied: boolean; balance: number }[]
      }
      iap_apply: {
        Args: {
          p_coins: number
          p_kind: string
          p_product: string
          p_provider: string
          p_sandbox: boolean
          p_tier: string | null
          p_tx: string
          p_user: string
        }
        Returns: { applied: boolean; balance: number; restored: boolean; tier: string }[]
      }
      consume_ad_reward: {
        Args: { p_amount: number; p_ref: string; p_user: string }
        Returns: { applied: boolean; balance: number }[]
      }
    }
    Enums: {
      confidence_level: "guess" | "think" | "sure"
      game_mode: "secret_choice" | "prediction" | "orderline" | "mixed" | "bluff"
      participant_role: "owner" | "guest"
      participant_status: "invited" | "joined" | "playing" | "completed"
      payment_status: "pending" | "paid" | "failed" | "refunded"
      room_status:
        | "created"
        | "owner_playing"
        | "owner_completed"
        | "waiting_guest"
        | "guest_joined"
        | "guest_playing"
        | "guest_completed"
        | "result_ready"
        | "completed"
        | "expired"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      confidence_level: ["guess", "think", "sure"],
      game_mode: ["secret_choice", "prediction", "orderline", "mixed", "bluff"],
      participant_role: ["owner", "guest"],
      participant_status: ["invited", "joined", "playing", "completed"],
      payment_status: ["pending", "paid", "failed", "refunded"],
      room_status: [
        "created",
        "owner_playing",
        "owner_completed",
        "waiting_guest",
        "guest_joined",
        "guest_playing",
        "guest_completed",
        "result_ready",
        "completed",
        "expired",
      ],
    },
  },
} as const

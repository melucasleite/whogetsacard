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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      groups: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      people: {
        Row: {
          city: string
          country: string
          created_at: string
          id: string
          line1: string
          line2: string
          name: string
          name_key: string | null
          neighborhood: string
          notes: string
          postal_code: string
          region: string
          search: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string
          country?: string
          created_at?: string
          id?: string
          line1?: string
          line2?: string
          name: string
          name_key?: never
          neighborhood?: string
          notes?: string
          postal_code?: string
          region?: string
          search?: never
          updated_at?: string
          user_id?: string
        }
        Update: {
          city?: string
          country?: string
          created_at?: string
          id?: string
          line1?: string
          line2?: string
          name?: string
          name_key?: never
          neighborhood?: string
          notes?: string
          postal_code?: string
          region?: string
          search?: never
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      person_groups: {
        Row: {
          group_id: string
          person_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          person_id: string
          user_id?: string
        }
        Update: {
          group_id?: string
          person_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_groups_group_id_user_id_fkey"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "person_groups_person_id_user_id_fkey"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "person_groups_person_id_user_id_fkey"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people_list"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      card_details: {
        Row: { user_id: string; person_id: string; season: number; signer: string; message: string; signed: boolean }
        ComputedFields: never
        Insert: { user_id: string; person_id: string; season: number; signer?: string; message?: string; signed?: boolean }
        Update: { user_id?: string; person_id?: string; season?: number; signer?: string; message?: string; signed?: boolean }
        Relationships: [
          {
            foreignKeyName: "card_details_person_id_user_id_fkey"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people_list"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      printed_cards: {
        Row: {
          person_id: string
          printed_at: string
          season: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          person_id: string
          printed_at?: string
          season?: number
          user_id?: string
        }
        Update: {
          person_id?: string
          printed_at?: string
          season?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "printed_cards_person_id_user_id_fkey"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "printed_cards_person_id_user_id_fkey"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people_list"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      sent_cards: {
        Row: {
          person_id: string
          season: number
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          person_id: string
          season?: number
          sent_at?: string
          user_id?: string
        }
        Update: {
          person_id?: string
          season?: number
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sent_cards_person_id_user_id_fkey"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "sent_cards_person_id_user_id_fkey"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people_list"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      settings: {
        Row: {
          envelope_height: number
          envelope_style: string
          envelope_width: number
          from_country: string
          return_address: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          envelope_height?: number
          envelope_style?: string
          envelope_width?: number
          from_country?: string
          return_address?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          envelope_height?: number
          envelope_style?: string
          envelope_width?: number
          from_country?: string
          return_address?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      people_list: {
        Row: {
          city: string | null
          country: string | null
          created_at: string | null
          group_ids: string[] | null
          id: string | null
          line1: string | null
          line2: string | null
          name: string | null
          name_key: string | null
          neighborhood: string | null
          notes: string | null
          postal_code: string | null
          cards: Record<string, {signer:string; message:string}> | null
          signed_seasons: number[] | null
          printed_seasons: number[] | null
          region: string | null
          search: string | null
          sent: boolean | null
          sent_seasons: number[] | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string | null
          group_ids?: never
          id?: string | null
          line1?: string | null
          line2?: string | null
          name?: string | null
          name_key?: string | null
          neighborhood?: string | null
          notes?: string | null
          postal_code?: string | null
          cards?: never
          signed_seasons?: never
          printed_seasons?: never
          region?: string | null
          search?: string | null
          sent?: never
          sent_seasons?: never
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string | null
          group_ids?: never
          id?: string | null
          line1?: string | null
          line2?: string | null
          name?: string | null
          name_key?: string | null
          neighborhood?: string | null
          notes?: string | null
          postal_code?: string | null
          cards?: never
          signed_seasons?: never
          printed_seasons?: never
          region?: string | null
          search?: string | null
          sent?: never
          sent_seasons?: never
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_team_invite: { Args: { invite_token: string }; Returns: string }
      add_to_group: {
        Args: { ids: string[]; target: string }
        Returns: undefined
      }
      address_book_summary: { Args: { for_season?: number }; Returns: Json }
      can_access_project: { Args: { project: string }; Returns: boolean }
      complete_address_invite: {
        Args: { address: Json; invite_token: string }
        Returns: boolean
      }
      copy_project_invite: { Args: { invite_id: string }; Returns: string }
      create_project_invite: {
        Args: {
          invite_country?: string
          invite_kind: string
          invite_label: string
          invite_locale?: string
          invite_recipient?: string
          invite_required_fields?: string[]
          invite_sender?: string
        }
        Returns: string
      }
      current_season: { Args: Record<PropertyKey, never>; Returns: number }
      delete_people: { Args: { ids: string[] }; Returns: undefined }
      fold: { Args: { value: string }; Returns: string }
      get_project_invite: {
        Args: { invite_kind: string; invite_token: string }
        Returns: {
          accepted: boolean
          country: string
          joined_project: string
          label: string
          locale: string
          sender: string
          status: string
          year: number
        }[]
      }
      mark_sent: {
        Args: { for_season?: number; ids: string[]; sent: boolean }
        Returns: undefined
      }
      people_by_ids: {
        Args: { ids: string[] }
        Returns: {
          city: string | null
          country: string | null
          created_at: string | null
          group_ids: string[] | null
          id: string | null
          line1: string | null
          line2: string | null
          name: string | null
          name_key: string | null
          neighborhood: string | null
          notes: string | null
          postal_code: string | null
          cards: Record<string, {signer:string; message:string}> | null
          signed_seasons: number[] | null
          printed_seasons: number[] | null
          region: string | null
          search: string | null
          sent: boolean | null
          sent_seasons: number[] | null
          updated_at: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "people_list"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      project_add_to_group: {
        Args: { ids: string[]; project: string; target: string }
        Returns: undefined
      }
      project_delete_people: {
        Args: { ids: string[]; project: string }
        Returns: undefined
      }
      project_invites: {
        Args: { invite_kind?: string; page_offset?: number }
        Returns: {
          accepted_at: string
          completed_at: string
          country: string
          created_at: string
          expires_at: string
          id: string
          kind: string
          label: string
          locale: string
          member_email: string
          status: string
        }[]
      }
      project_mark_printed: {
        Args: {
          for_season?: number
          ids: string[]
          printed: boolean
          project: string
        }
        Returns: undefined
      }
      project_save_card: {
        Args: { project: string; recipient: string; for_season: number; signer_name: string; body: string; is_printed: boolean; is_signed: boolean; is_sent: boolean }
        Returns: undefined
      }
      project_mark_signed: {
        Args: { project: string; ids: string[]; signed: boolean; for_season?: number }
        Returns: undefined
      }
      project_mark_sent: {
        Args: {
          for_season?: number
          ids: string[]
          project: string
          sent: boolean
        }
        Returns: undefined
      }
      project_people_by_ids: {
        Args: { ids: string[]; project: string }
        Returns: {
          city: string | null
          country: string | null
          created_at: string | null
          group_ids: string[] | null
          id: string | null
          line1: string | null
          line2: string | null
          name: string | null
          name_key: string | null
          neighborhood: string | null
          notes: string | null
          postal_code: string | null
          cards: Record<string, {signer:string; message:string}> | null
          signed_seasons: number[] | null
          printed_seasons: number[] | null
          region: string | null
          search: string | null
          sent: boolean | null
          sent_seasons: number[] | null
          updated_at: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "people_list"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      project_summary: {
        Args: { for_season?: number; project: string }
        Returns: Json
      }
      project_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          id: string
          joined_at: string
        }[]
      }
      revoke_project_invite: { Args: { invite_id: string }; Returns: boolean }
      shared_projects: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          owner_email: string
        }[]
      }
      start_address_invite: { Args: { invite_token: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

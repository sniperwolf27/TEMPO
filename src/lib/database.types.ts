export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      appointment_status_history: {
        Row: {
          appointment_id: string;
          business_id: string;
          changed_by: string | null;
          created_at: string;
          from_status: Database["public"]["Enums"]["appointment_status"] | null;
          id: number;
          note: string | null;
          to_status: Database["public"]["Enums"]["appointment_status"];
        };
        ComputedFields: never;
        Insert: {
          appointment_id: string;
          business_id: string;
          changed_by?: string | null;
          created_at?: string;
          from_status?:
            Database["public"]["Enums"]["appointment_status"] | null;
          id?: never;
          note?: string | null;
          to_status: Database["public"]["Enums"]["appointment_status"];
        };
        Update: {
          appointment_id?: string;
          business_id?: string;
          changed_by?: string | null;
          created_at?: string;
          from_status?:
            Database["public"]["Enums"]["appointment_status"] | null;
          id?: never;
          note?: string | null;
          to_status?: Database["public"]["Enums"]["appointment_status"];
        };
        Relationships: [
          {
            foreignKeyName: "appointment_status_history_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointment_status_history_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointment_status_history_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      appointments: {
        Row: {
          blocked_until: string;
          business_id: string;
          cancellation_reason: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          customer_id: string;
          customer_notes: string;
          employee_id: string;
          ends_at: string;
          id: string;
          price_cents: number;
          service_id: string;
          service_name: string;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
          updated_at: string;
          is_flexible: boolean;
          manage_token_hash: string | null;
          reminder_sent_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          blocked_until: string;
          business_id: string;
          cancellation_reason?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          customer_id: string;
          customer_notes?: string;
          employee_id: string;
          ends_at: string;
          id?: string;
          price_cents: number;
          service_id: string;
          service_name: string;
          starts_at: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
          is_flexible?: boolean;
          manage_token_hash?: string | null;
          reminder_sent_at?: string | null;
        };
        Update: {
          blocked_until?: string;
          business_id?: string;
          cancellation_reason?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          customer_id?: string;
          customer_notes?: string;
          employee_id?: string;
          ends_at?: string;
          id?: string;
          price_cents?: number;
          service_id?: string;
          service_name?: string;
          starts_at?: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
          is_flexible?: boolean;
          manage_token_hash?: string | null;
          reminder_sent_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "appointments_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_customer_id_business_id_fkey";
            columns: ["customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "appointments_employee_id_business_id_fkey";
            columns: ["employee_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "appointments_service_id_business_id_fkey";
            columns: ["service_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          id: number;
          summary: string;
          target_id: string | null;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          summary?: string;
          target_id?: string | null;
          target_type: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          summary?: string;
          target_id?: string | null;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      business_categories: {
        Row: {
          created_at: string;
          description: string;
          icon: string;
          id: string;
          is_active: boolean;
          name: string;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          icon?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          icon?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      business_hours: {
        Row: {
          business_id: string;
          closes_at: string;
          opens_at: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          closes_at: string;
          opens_at: string;
          weekday: number;
        };
        Update: {
          business_id?: string;
          closes_at?: string;
          opens_at?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "business_hours_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      business_members: {
        Row: {
          business_id: string;
          created_at: string;
          role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      business_settings: {
        Row: {
          allow_any_professional: boolean;
          auto_confirm: boolean;
          booking_policy_text: string;
          business_id: string;
          cancellation_window_hours: number;
          max_advance_days: number;
          min_notice_minutes: number;
          reschedule_window_hours: number;
          slot_interval_minutes: number;
          updated_at: string;
          allow_guest_booking: boolean;
          reminder_hours: number;
          email_new_bookings: boolean;
        };
        ComputedFields: never;
        Insert: {
          allow_any_professional?: boolean;
          auto_confirm?: boolean;
          booking_policy_text?: string;
          business_id: string;
          cancellation_window_hours?: number;
          max_advance_days?: number;
          min_notice_minutes?: number;
          reschedule_window_hours?: number;
          slot_interval_minutes?: number;
          updated_at?: string;
          allow_guest_booking?: boolean;
          reminder_hours?: number;
          email_new_bookings?: boolean;
        };
        Update: {
          allow_any_professional?: boolean;
          auto_confirm?: boolean;
          booking_policy_text?: string;
          business_id?: string;
          cancellation_window_hours?: number;
          max_advance_days?: number;
          min_notice_minutes?: number;
          reschedule_window_hours?: number;
          slot_interval_minutes?: number;
          updated_at?: string;
          allow_guest_booking?: boolean;
          reminder_hours?: number;
          email_new_bookings?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "business_settings_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: true;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      businesses: {
        Row: {
          address_line: string;
          category_id: string | null;
          city: string;
          country: string;
          cover_url: string | null;
          created_at: string;
          currency: string;
          description: string;
          email: string | null;
          id: string;
          logo_url: string | null;
          name: string;
          owner_id: string;
          phone: string | null;
          postal_code: string;
          region: string;
          slug: string;
          status: Database["public"]["Enums"]["business_status"];
          status_reason: string | null;
          tagline: string;
          timezone: string;
          updated_at: string;
          website: string | null;
          brand_color: string | null;
          whatsapp: string | null;
          instagram: string | null;
        };
        ComputedFields: never;
        Insert: {
          address_line?: string;
          category_id?: string | null;
          city?: string;
          country?: string;
          cover_url?: string | null;
          created_at?: string;
          currency?: string;
          description?: string;
          email?: string | null;
          id?: string;
          logo_url?: string | null;
          name: string;
          owner_id: string;
          phone?: string | null;
          postal_code?: string;
          region?: string;
          slug: string;
          status?: Database["public"]["Enums"]["business_status"];
          status_reason?: string | null;
          tagline?: string;
          timezone?: string;
          updated_at?: string;
          website?: string | null;
          brand_color?: string | null;
          whatsapp?: string | null;
          instagram?: string | null;
        };
        Update: {
          address_line?: string;
          category_id?: string | null;
          city?: string;
          country?: string;
          cover_url?: string | null;
          created_at?: string;
          currency?: string;
          description?: string;
          email?: string | null;
          id?: string;
          logo_url?: string | null;
          name?: string;
          owner_id?: string;
          phone?: string | null;
          postal_code?: string;
          region?: string;
          slug?: string;
          status?: Database["public"]["Enums"]["business_status"];
          status_reason?: string | null;
          tagline?: string;
          timezone?: string;
          updated_at?: string;
          website?: string | null;
          brand_color?: string | null;
          whatsapp?: string | null;
          instagram?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "businesses_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "business_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "businesses_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: {
          business_id: string;
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          notes: string;
          phone: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          email?: string | null;
          full_name: string;
          id?: string;
          notes?: string;
          phone?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          notes?: string;
          phone?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "customers_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      employee_schedules: {
        Row: {
          break_end: string | null;
          break_start: string | null;
          business_id: string;
          employee_id: string;
          end_time: string;
          start_time: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          break_end?: string | null;
          break_start?: string | null;
          business_id: string;
          employee_id: string;
          end_time: string;
          start_time: string;
          weekday: number;
        };
        Update: {
          break_end?: string | null;
          break_start?: string | null;
          business_id?: string;
          employee_id?: string;
          end_time?: string;
          start_time?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "employee_schedules_employee_id_business_id_fkey";
            columns: ["employee_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      employee_services: {
        Row: {
          business_id: string;
          employee_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          employee_id: string;
          service_id: string;
        };
        Update: {
          business_id?: string;
          employee_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employee_services_employee_id_business_id_fkey";
            columns: ["employee_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "employee_services_service_id_business_id_fkey";
            columns: ["service_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      employees: {
        Row: {
          avatar_url: string | null;
          bio: string;
          business_id: string;
          color: string;
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          sort_order: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          bio?: string;
          business_id: string;
          color?: string;
          created_at?: string;
          full_name: string;
          id?: string;
          is_active?: boolean;
          sort_order?: number;
          title?: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string;
          business_id?: string;
          color?: string;
          created_at?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          sort_order?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employees_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          business_id: string | null;
          created_at: string;
          id: string;
          link: string | null;
          read_at: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string;
          business_id?: string | null;
          created_at?: string;
          id?: string;
          link?: string | null;
          read_at?: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          body?: string;
          business_id?: string | null;
          created_at?: string;
          id?: string;
          link?: string | null;
          read_at?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_settings: {
        Row: {
          allow_business_signup: boolean;
          default_currency: string;
          default_timezone: string;
          id: boolean;
          platform_name: string;
          require_business_approval: boolean;
          support_email: string;
          updated_at: string;
          plan_price: string;
          plan_period: string;
          plan_note: string;
          sales_whatsapp: string;
        };
        ComputedFields: never;
        Insert: {
          allow_business_signup?: boolean;
          default_currency?: string;
          default_timezone?: string;
          id?: boolean;
          platform_name?: string;
          require_business_approval?: boolean;
          support_email?: string;
          updated_at?: string;
          plan_price?: string;
          plan_period?: string;
          plan_note?: string;
          sales_whatsapp?: string;
        };
        Update: {
          allow_business_signup?: boolean;
          default_currency?: string;
          default_timezone?: string;
          id?: boolean;
          platform_name?: string;
          require_business_approval?: boolean;
          support_email?: string;
          updated_at?: string;
          plan_price?: string;
          plan_period?: string;
          plan_note?: string;
          sales_whatsapp?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          phone: string | null;
          role: Database["public"]["Enums"]["platform_role"];
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          email: string;
          full_name?: string;
          id: string;
          is_active?: boolean;
          phone?: string | null;
          role?: Database["public"]["Enums"]["platform_role"];
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          phone?: string | null;
          role?: Database["public"]["Enums"]["platform_role"];
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      schedule_exceptions: {
        Row: {
          business_id: string;
          created_at: string;
          employee_id: string | null;
          ends_at: string;
          id: string;
          kind: Database["public"]["Enums"]["exception_kind"];
          reason: string;
          starts_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          employee_id?: string | null;
          ends_at: string;
          id?: string;
          kind?: Database["public"]["Enums"]["exception_kind"];
          reason?: string;
          starts_at: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          employee_id?: string | null;
          ends_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["exception_kind"];
          reason?: string;
          starts_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "schedule_exceptions_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "schedule_exceptions_employee_id_business_id_fkey";
            columns: ["employee_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      services: {
        Row: {
          buffer_minutes: number;
          business_id: string;
          category: string;
          created_at: string;
          description: string;
          duration_minutes: number;
          id: string;
          is_active: boolean;
          name: string;
          price_cents: number;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          buffer_minutes?: number;
          business_id: string;
          category?: string;
          created_at?: string;
          description?: string;
          duration_minutes: number;
          id?: string;
          is_active?: boolean;
          name: string;
          price_cents?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          buffer_minutes?: number;
          business_id?: string;
          category?: string;
          created_at?: string;
          description?: string;
          duration_minutes?: number;
          id?: string;
          is_active?: boolean;
          name?: string;
          price_cents?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "services_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      _compute_slots: {
        Args: {
          p_business_id: string;
          p_date: string;
          p_employee_id?: string;
          p_enforce_policies?: boolean;
          p_exclude_appointment?: string;
          p_service_id: string;
        };
        Returns: {
          employee_id: string;
          slot_end: string;
          slot_start: string;
        }[];
      };
      book_appointment: {
        Args: {
          p_business_id: string;
          p_employee_id?: string;
          p_notes?: string;
          p_service_id: string;
          p_starts_at: string;
        };
        Returns: string;
      };
      business_analytics: {
        Args: { p_business_id: string; p_from: string; p_to: string };
        Returns: Json;
      };
      business_customers: {
        Args: { p_business_id: string };
        Returns: {
          appointments: number;
          completed: number;
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          last_visit: string;
          lifetime_cents: number;
          next_visit: string;
          no_shows: number;
          notes: string;
          phone: string;
          user_id: string;
        }[];
      };
      cancel_appointment: {
        Args: { p_appointment_id: string; p_reason?: string };
        Returns: undefined;
      };
      create_business: {
        Args: {
          p_category_id: string;
          p_city?: string;
          p_country?: string;
          p_currency?: string;
          p_name: string;
          p_slug: string;
          p_tagline?: string;
          p_timezone: string;
        };
        Returns: string;
      };
      create_business_appointment: {
        Args: {
          p_business_id: string;
          p_customer_id: string;
          p_employee_id: string;
          p_notes?: string;
          p_service_id: string;
          p_starts_at: string;
        };
        Returns: string;
      };
      estado_cita_es: {
        Args: { p: Database["public"]["Enums"]["appointment_status"] };
        Returns: string;
      };
      estado_negocio_es: {
        Args: { p: Database["public"]["Enums"]["business_status"] };
        Returns: string;
      };
      fecha_es: { Args: { p_ts: string; p_tz: string }; Returns: string };
      get_available_days: {
        Args: {
          p_business_id: string;
          p_days?: number;
          p_employee_id?: string;
          p_from: string;
          p_service_id: string;
        };
        Returns: {
          day: string;
          slots: number;
        }[];
      };
      get_available_slots: {
        Args: {
          p_business_id: string;
          p_date: string;
          p_employee_id?: string;
          p_service_id: string;
        };
        Returns: {
          employee_id: string;
          slot_end: string;
          slot_start: string;
        }[];
      };
      get_business_slots: {
        Args: {
          p_business_id: string;
          p_date: string;
          p_employee_id?: string;
          p_exclude_appointment?: string;
          p_service_id: string;
        };
        Returns: {
          employee_id: string;
          slot_end: string;
          slot_start: string;
        }[];
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_api_request: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_business_manager: {
        Args: { p_business_id: string };
        Returns: boolean;
      };
      is_business_member: { Args: { p_business_id: string }; Returns: boolean };
      is_business_public: { Args: { p_business_id: string }; Returns: boolean };
      is_own_customer_record: {
        Args: { p_customer_id: string };
        Returns: boolean;
      };
      is_valid_timezone: { Args: { p_tz: string }; Returns: boolean };
      my_appointments: {
        Args: Record<PropertyKey, never>;
        Returns: {
          blocked_until: string;
          business_id: string;
          cancellation_reason: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          customer_id: string;
          customer_notes: string;
          employee_id: string;
          ends_at: string;
          id: string;
          price_cents: number;
          service_id: string;
          service_name: string;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "appointments";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      notify_business_members: {
        Args: {
          p_body: string;
          p_business_id: string;
          p_link: string;
          p_title: string;
          p_type: string;
        };
        Returns: undefined;
      };
      platform_analytics: {
        Args: { p_currency?: string; p_from: string; p_to: string };
        Returns: Json;
      };
      reschedule_appointment: {
        Args: {
          p_appointment_id: string;
          p_employee_id?: string;
          p_starts_at: string;
        };
        Returns: undefined;
      };
      rol_es: {
        Args: { p: Database["public"]["Enums"]["platform_role"] };
        Returns: string;
      };
      save_business_hours: {
        Args: { p_business_id: string; p_hours: Json };
        Returns: undefined;
      };
      save_employee_assignments: {
        Args: {
          p_employee_id: string;
          p_schedule: Json;
          p_service_ids: string[];
        };
        Returns: undefined;
      };
      set_appointment_status: {
        Args: {
          p_appointment_id: string;
          p_note?: string;
          p_status: Database["public"]["Enums"]["appointment_status"];
        };
        Returns: undefined;
      };
      shares_business_with: {
        Args: { p_profile_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      appointment_status:
        "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
      business_status: "pending" | "active" | "suspended" | "deactivated";
      exception_kind: "holiday" | "time_off" | "blocked";
      member_role: "owner" | "manager" | "staff";
      platform_role: "customer" | "business_owner" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      appointment_status: [
        "pending",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
      ],
      business_status: ["pending", "active", "suspended", "deactivated"],
      exception_kind: ["holiday", "time_off", "blocked"],
      member_role: ["owner", "manager", "staff"],
      platform_role: ["customer", "business_owner", "admin"],
    },
  },
} as const;

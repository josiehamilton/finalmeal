export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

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
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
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
      activities: {
        Row: {
          actor_id: string;
          created_at: string;
          id: string;
          list_id: string | null;
          other_pick_id: string | null;
          pick_id: string | null;
          target_user_id: string | null;
          type: Database['public']['Enums']['activity_type'];
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          created_at?: string;
          id?: string;
          list_id?: string | null;
          other_pick_id?: string | null;
          pick_id?: string | null;
          target_user_id?: string | null;
          type: Database['public']['Enums']['activity_type'];
        };
        Update: {
          actor_id?: string;
          created_at?: string;
          id?: string;
          list_id?: string | null;
          other_pick_id?: string | null;
          pick_id?: string | null;
          target_user_id?: string | null;
          type?: Database['public']['Enums']['activity_type'];
        };
        Relationships: [
          {
            foreignKeyName: 'activities_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activities_list_id_fkey';
            columns: ['list_id'];
            isOneToOne: false;
            referencedRelation: 'shared_lists';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activities_other_pick_id_fkey';
            columns: ['other_pick_id'];
            isOneToOne: false;
            referencedRelation: 'picks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activities_pick_id_fkey';
            columns: ['pick_id'];
            isOneToOne: false;
            referencedRelation: 'picks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activities_target_user_id_fkey';
            columns: ['target_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      attestation_challenges: {
        Row: {
          challenge: string;
          created_at: string;
          id: string;
          used_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge: string;
          created_at?: string;
          id?: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          challenge?: string;
          created_at?: string;
          id?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'attestation_challenges_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blocks_blocked_id_fkey';
            columns: ['blocked_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'blocks_blocker_id_fkey';
            columns: ['blocker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      cities: {
        Row: {
          ascii_name: string;
          country: string;
          country_name: string;
          geoname_id: number;
          id: string;
          location: unknown;
          name: string;
          population: number;
          region_code: string | null;
          region_name: string | null;
          city_label: string | null;
        };
        ComputedFields: 'city_label';
        Insert: {
          ascii_name: string;
          country: string;
          country_name: string;
          geoname_id: number;
          id?: string;
          location: unknown;
          name: string;
          population?: number;
          region_code?: string | null;
          region_name?: string | null;
        };
        Update: {
          ascii_name?: string;
          country?: string;
          country_name?: string;
          geoname_id?: number;
          id?: string;
          location?: unknown;
          name?: string;
          population?: number;
          region_code?: string | null;
          region_name?: string | null;
        };
        Relationships: [];
      };
      data_exports: {
        Row: {
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'data_exports_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      device_attestations: {
        Row: {
          checked_at: string;
          created_at: string;
          id: string;
          key_id: string | null;
          platform: string;
          result: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string;
          created_at?: string;
          id?: string;
          key_id?: string | null;
          platform: string;
          result?: string | null;
          user_id: string;
        };
        Update: {
          checked_at?: string;
          created_at?: string;
          id?: string;
          key_id?: string | null;
          platform?: string;
          result?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'device_attestations_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      dishes: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          merged_into_id: string | null;
          name: string;
          name_key: string;
          place_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          merged_into_id?: string | null;
          name: string;
          name_key: string;
          place_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          merged_into_id?: string | null;
          name?: string;
          name_key?: string;
          place_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'dishes_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'dishes_merged_into_id_fkey';
            columns: ['merged_into_id'];
            isOneToOne: false;
            referencedRelation: 'dish_stats';
            referencedColumns: ['dish_id'];
          },
          {
            foreignKeyName: 'dishes_merged_into_id_fkey';
            columns: ['merged_into_id'];
            isOneToOne: false;
            referencedRelation: 'dishes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'dishes_place_id_fkey';
            columns: ['place_id'];
            isOneToOne: false;
            referencedRelation: 'places';
            referencedColumns: ['id'];
          },
        ];
      };
      follow_push_log: {
        Row: {
          actor_id: string;
          last_pushed_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          last_pushed_at: string;
          user_id: string;
        };
        Update: {
          actor_id?: string;
          last_pushed_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'follow_push_log_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'follow_push_log_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      follows: {
        Row: {
          created_at: string;
          followee_id: string;
          follower_id: string;
          status: Database['public']['Enums']['follow_status'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          followee_id: string;
          follower_id: string;
          status?: Database['public']['Enums']['follow_status'];
        };
        Update: {
          created_at?: string;
          followee_id?: string;
          follower_id?: string;
          status?: Database['public']['Enums']['follow_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'follows_followee_id_fkey';
            columns: ['followee_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'follows_follower_id_fkey';
            columns: ['follower_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      list_save_push_log: {
        Row: {
          actor_id: string;
          last_pushed_at: string;
          list_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          last_pushed_at: string;
          list_id: string;
        };
        Update: {
          actor_id?: string;
          last_pushed_at?: string;
          list_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'list_save_push_log_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'list_save_push_log_list_id_fkey';
            columns: ['list_id'];
            isOneToOne: false;
            referencedRelation: 'shared_lists';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_preferences: {
        Row: {
          created_at: string;
          push_dethroned: boolean;
          push_friends_finals: boolean;
          push_new_followers: boolean;
          push_saves: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          push_dethroned?: boolean;
          push_friends_finals?: boolean;
          push_new_followers?: boolean;
          push_saves?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          push_dethroned?: boolean;
          push_friends_finals?: boolean;
          push_new_followers?: boolean;
          push_saves?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notification_preferences_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          activity_id: string;
          created_at: string;
          id: string;
          read_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          activity_id: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          user_id: string;
        };
        Update: {
          activity_id?: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_activity_id_fkey';
            columns: ['activity_id'];
            isOneToOne: false;
            referencedRelation: 'activities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      pick_tags: {
        Row: {
          created_at: string;
          pick_id: string;
          tag_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          pick_id: string;
          tag_id: string;
        };
        Update: {
          created_at?: string;
          pick_id?: string;
          tag_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pick_tags_pick_id_fkey';
            columns: ['pick_id'];
            isOneToOne: false;
            referencedRelation: 'picks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pick_tags_tag_id_fkey';
            columns: ['tag_id'];
            isOneToOne: false;
            referencedRelation: 'tags';
            referencedColumns: ['id'];
          },
        ];
      };
      picks: {
        Row: {
          created_at: string;
          dish_id: string;
          id: string;
          note: string | null;
          original_dish_name: string;
          photo_path: string | null;
          slot: number | null;
          tier: Database['public']['Enums']['pick_tier'];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          dish_id: string;
          id?: string;
          note?: string | null;
          original_dish_name: string;
          photo_path?: string | null;
          slot?: number | null;
          tier: Database['public']['Enums']['pick_tier'];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          dish_id?: string;
          id?: string;
          note?: string | null;
          original_dish_name?: string;
          photo_path?: string | null;
          slot?: number | null;
          tier?: Database['public']['Enums']['pick_tier'];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'picks_dish_id_fkey';
            columns: ['dish_id'];
            isOneToOne: false;
            referencedRelation: 'dish_stats';
            referencedColumns: ['dish_id'];
          },
          {
            foreignKeyName: 'picks_dish_id_fkey';
            columns: ['dish_id'];
            isOneToOne: false;
            referencedRelation: 'dishes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'picks_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      places: {
        Row: {
          address: string | null;
          area: string | null;
          category_ids: string[];
          category_labels: string[];
          city: string;
          closed_at: string | null;
          country: string;
          created_at: string;
          created_by: string | null;
          geocode_attempts: number;
          geocode_claimed_at: string | null;
          geocode_status: string;
          geocoded_at: string | null;
          geocoder: string | null;
          id: string;
          last_seen_release: string | null;
          location: unknown;
          location_precision: string;
          merged_into_id: string | null;
          name: string;
          no_fixed_address: boolean;
          postcode: string | null;
          region: string | null;
          search_key: string | null;
          source: Database['public']['Enums']['place_source'];
          source_id: string | null;
          updated_at: string;
          mask_place: {
            address: string | null;
            area: string | null;
            category_ids: string[];
            category_labels: string[];
            city: string;
            closed_at: string | null;
            country: string;
            created_at: string;
            created_by: string | null;
            geocode_attempts: number;
            geocode_claimed_at: string | null;
            geocode_status: string;
            geocoded_at: string | null;
            geocoder: string | null;
            id: string;
            last_seen_release: string | null;
            location: unknown;
            location_precision: string;
            merged_into_id: string | null;
            name: string;
            no_fixed_address: boolean;
            postcode: string | null;
            region: string | null;
            search_key: string | null;
            source: Database['public']['Enums']['place_source'];
            source_id: string | null;
            updated_at: string;
          } | null;
        };
        ComputedFields: 'mask_place';
        Insert: {
          address?: string | null;
          area?: string | null;
          category_ids?: string[];
          category_labels?: string[];
          city: string;
          closed_at?: string | null;
          country: string;
          created_at?: string;
          created_by?: string | null;
          geocode_attempts?: number;
          geocode_claimed_at?: string | null;
          geocode_status?: string;
          geocoded_at?: string | null;
          geocoder?: string | null;
          id?: string;
          last_seen_release?: string | null;
          location: unknown;
          location_precision?: string;
          merged_into_id?: string | null;
          name: string;
          no_fixed_address?: boolean;
          postcode?: string | null;
          region?: string | null;
          search_key?: never;
          source: Database['public']['Enums']['place_source'];
          source_id?: string | null;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          area?: string | null;
          category_ids?: string[];
          category_labels?: string[];
          city?: string;
          closed_at?: string | null;
          country?: string;
          created_at?: string;
          created_by?: string | null;
          geocode_attempts?: number;
          geocode_claimed_at?: string | null;
          geocode_status?: string;
          geocoded_at?: string | null;
          geocoder?: string | null;
          id?: string;
          last_seen_release?: string | null;
          location?: unknown;
          location_precision?: string;
          merged_into_id?: string | null;
          name?: string;
          no_fixed_address?: boolean;
          postcode?: string | null;
          region?: string | null;
          search_key?: never;
          source?: Database['public']['Enums']['place_source'];
          source_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'places_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'places_merged_into_id_fkey';
            columns: ['merged_into_id'];
            isOneToOne: false;
            referencedRelation: 'places';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          affiliation_note: string | null;
          avatar_path: string | null;
          bio: string | null;
          created_at: string;
          display_name: string;
          home_city_id: string | null;
          home_location: unknown;
          home_place_text: string | null;
          id: string;
          is_business_affiliated: boolean;
          onboarded_at: string | null;
          show_home_city: boolean;
          trust_level: Database['public']['Enums']['trust_level'];
          updated_at: string;
          username: string;
          visibility: Database['public']['Enums']['profile_visibility'];
        };
        ComputedFields: never;
        Insert: {
          affiliation_note?: string | null;
          avatar_path?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name: string;
          home_city_id?: string | null;
          home_location?: unknown;
          home_place_text?: string | null;
          id: string;
          is_business_affiliated?: boolean;
          onboarded_at?: string | null;
          show_home_city?: boolean;
          trust_level?: Database['public']['Enums']['trust_level'];
          updated_at?: string;
          username: string;
          visibility?: Database['public']['Enums']['profile_visibility'];
        };
        Update: {
          affiliation_note?: string | null;
          avatar_path?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string;
          home_city_id?: string | null;
          home_location?: unknown;
          home_place_text?: string | null;
          id?: string;
          is_business_affiliated?: boolean;
          onboarded_at?: string | null;
          show_home_city?: boolean;
          trust_level?: Database['public']['Enums']['trust_level'];
          updated_at?: string;
          username?: string;
          visibility?: Database['public']['Enums']['profile_visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_home_city_id_fkey';
            columns: ['home_city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      push_outbox: {
        Row: {
          activity_id: string;
          attempts: number;
          body: string;
          claimed_at: string | null;
          created_at: string;
          data: NonNullable<Json>;
          id: string;
          not_before: string | null;
          sender: string | null;
          sent_at: string | null;
          status: string;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          activity_id: string;
          attempts?: number;
          body: string;
          claimed_at?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          not_before?: string | null;
          sender?: string | null;
          sent_at?: string | null;
          status?: string;
          title: string;
          user_id: string;
        };
        Update: {
          activity_id?: string;
          attempts?: number;
          body?: string;
          claimed_at?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          not_before?: string | null;
          sender?: string | null;
          sent_at?: string | null;
          status?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_outbox_activity_id_fkey';
            columns: ['activity_id'];
            isOneToOne: false;
            referencedRelation: 'activities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'push_outbox_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      push_tickets: {
        Row: {
          checked_at: string | null;
          created_at: string;
          expo_token: string;
          id: string;
          outbox_id: string;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string | null;
          created_at?: string;
          expo_token: string;
          id?: string;
          outbox_id: string;
          ticket_id: string;
        };
        Update: {
          checked_at?: string | null;
          created_at?: string;
          expo_token?: string;
          id?: string;
          outbox_id?: string;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tickets_outbox_id_fkey';
            columns: ['outbox_id'];
            isOneToOne: false;
            referencedRelation: 'push_outbox';
            referencedColumns: ['id'];
          },
        ];
      };
      push_tokens: {
        Row: {
          created_at: string;
          expo_token: string;
          id: string;
          platform: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expo_token: string;
          id?: string;
          platform?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expo_token?: string;
          id?: string;
          platform?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          reason: Database['public']['Enums']['report_reason'];
          reporter_id: string | null;
          resolved_at: string | null;
          status: Database['public']['Enums']['report_status'];
          target_id: string;
          target_type: Database['public']['Enums']['report_target'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: Database['public']['Enums']['report_reason'];
          reporter_id?: string | null;
          resolved_at?: string | null;
          status?: Database['public']['Enums']['report_status'];
          target_id: string;
          target_type: Database['public']['Enums']['report_target'];
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: Database['public']['Enums']['report_reason'];
          reporter_id?: string | null;
          resolved_at?: string | null;
          status?: Database['public']['Enums']['report_status'];
          target_id?: string;
          target_type?: Database['public']['Enums']['report_target'];
        };
        Relationships: [
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      retired_list_slugs: {
        Row: {
          retired_at: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          retired_at?: string;
          slug: string;
        };
        Update: {
          retired_at?: string;
          slug?: string;
        };
        Relationships: [];
      };
      save_push_log: {
        Row: {
          actor_id: string;
          last_pushed_at: string;
          pick_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          last_pushed_at: string;
          pick_id: string;
        };
        Update: {
          actor_id?: string;
          last_pushed_at?: string;
          pick_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'save_push_log_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'save_push_log_pick_id_fkey';
            columns: ['pick_id'];
            isOneToOne: false;
            referencedRelation: 'picks';
            referencedColumns: ['id'];
          },
        ];
      };
      saves: {
        Row: {
          created_at: string;
          dish_id: string;
          user_id: string;
          via_pick_id: string | null;
          via_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          dish_id: string;
          user_id: string;
          via_pick_id?: string | null;
          via_user_id?: string | null;
        };
        Update: {
          created_at?: string;
          dish_id?: string;
          user_id?: string;
          via_pick_id?: string | null;
          via_user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'saves_dish_id_fkey';
            columns: ['dish_id'];
            isOneToOne: false;
            referencedRelation: 'dish_stats';
            referencedColumns: ['dish_id'];
          },
          {
            foreignKeyName: 'saves_dish_id_fkey';
            columns: ['dish_id'];
            isOneToOne: false;
            referencedRelation: 'dishes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'saves_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'saves_via_pick_id_fkey';
            columns: ['via_pick_id'];
            isOneToOne: false;
            referencedRelation: 'picks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'saves_via_user_id_fkey';
            columns: ['via_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      shared_lists: {
        Row: {
          created_at: string;
          filter: NonNullable<Json>;
          id: string;
          is_active: boolean;
          note: string | null;
          owner_id: string;
          search_key: string;
          slug: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          filter?: NonNullable<Json>;
          id?: string;
          is_active?: boolean;
          note?: string | null;
          owner_id: string;
          search_key?: string;
          slug: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          filter?: NonNullable<Json>;
          id?: string;
          is_active?: boolean;
          note?: string | null;
          owner_id?: string;
          search_key?: string;
          slug?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shared_lists_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      tags: {
        Row: {
          aliases: string[];
          created_at: string;
          display_order: number | null;
          id: string;
          is_featured: boolean;
          kind: Database['public']['Enums']['tag_kind'];
          name: string;
          owner_id: string | null;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          aliases?: string[];
          created_at?: string;
          display_order?: number | null;
          id?: string;
          is_featured?: boolean;
          kind: Database['public']['Enums']['tag_kind'];
          name: string;
          owner_id?: string | null;
          slug: string;
        };
        Update: {
          aliases?: string[];
          created_at?: string;
          display_order?: number | null;
          id?: string;
          is_featured?: boolean;
          kind?: Database['public']['Enums']['tag_kind'];
          name?: string;
          owner_id?: string | null;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tags_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      trust_events: {
        Row: {
          created_at: string;
          from_level: Database['public']['Enums']['trust_level'];
          id: string;
          note: string | null;
          reason: string;
          to_level: Database['public']['Enums']['trust_level'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          from_level: Database['public']['Enums']['trust_level'];
          id?: string;
          note?: string | null;
          reason: string;
          to_level: Database['public']['Enums']['trust_level'];
          user_id: string;
        };
        Update: {
          created_at?: string;
          from_level?: Database['public']['Enums']['trust_level'];
          id?: string;
          note?: string | null;
          reason?: string;
          to_level?: Database['public']['Enums']['trust_level'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'trust_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      dish_stats: {
        Row: {
          dish_id: string | null;
          final_count: number | null;
          honorable_count: number | null;
          list_count: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      _begin_pick_write: { Args: Record<PropertyKey, never>; Returns: string };
      _blocked_with: { Args: { p_viewer: string }; Returns: string[] };
      _can_see: { Args: { p_owner: string; p_viewer: string }; Returns: boolean };
      _check_pick_photo: { Args: { p_path: string; p_uid: string }; Returns: undefined };
      _check_report_threshold: { Args: { p_user: string }; Returns: undefined };
      _claim_final_slot: {
        Args: { p_replace_slot: number; p_uid: string };
        Returns: Record<string, unknown>;
      };
      _clean_list_note: { Args: { p_note: string }; Returns: string };
      _clean_list_title: { Args: { p_title: string }; Returns: string };
      _close_slot_gap: { Args: { p_slot: number; p_uid: string }; Returns: undefined };
      _discover_dish_counts: {
        Args: { p_dish_ids: string[]; p_viewer: string };
        Returns: {
          dish_id: string;
          final_count: number;
          honorable_count: number;
          list_count: number;
        }[];
      };
      _discover_dishes: {
        Args: {
          p_center_lat?: number;
          p_center_lng?: number;
          p_dietary_ids?: string[];
          p_dish_ids?: string[];
          p_east: number;
          p_following_only?: boolean;
          p_food_type_ids?: string[];
          p_north: number;
          p_place_id?: string;
          p_radius_m?: number;
          p_south: number;
          p_tier?: Database['public']['Enums']['pick_tier'];
          p_viewer: string;
          p_west: number;
          p_with_people?: boolean;
        };
        Returns: {
          best_tier: Database['public']['Enums']['pick_tier'];
          dish_id: string;
          dish_name: string;
          distance_m: number;
          final_count: number;
          honorable_count: number;
          list_count: number;
          people: Json;
          photo_path: string;
          pick_id: string;
          place: Database['public']['Tables']['places']['Row'];
        }[];
      };
      _discover_picks: {
        Args: {
          p_center_lat?: number;
          p_center_lng?: number;
          p_dietary_ids?: string[];
          p_dish_ids?: string[];
          p_east: number;
          p_following_only?: boolean;
          p_food_type_ids?: string[];
          p_north: number;
          p_place_id?: string;
          p_radius_m?: number;
          p_south: number;
          p_tier?: Database['public']['Enums']['pick_tier'];
          p_viewer: string;
          p_west: number;
        };
        Returns: {
          created_at: string;
          dish_id: string;
          owner_id: string;
          owner_public: boolean;
          owner_trusted: boolean;
          pick_id: string;
          place_id: string;
          tier: Database['public']['Enums']['pick_tier'];
          viewer_follows: boolean;
        }[];
      };
      _evaluate_trust: {
        Args: { p_user: string };
        Returns: Database['public']['Enums']['trust_level'];
      };
      _export_list_filter: { Args: { p_filter: Json; p_uid: string }; Returns: Json };
      _feed_card: {
        Args: { p_pick_id: string; p_viewer: string };
        Returns: {
          actor_avatar_path: string;
          actor_display_name: string;
          actor_id: string;
          actor_username: string;
          dish_id: string;
          dish_name: string;
          list_count: number;
          note: string;
          photo_path: string;
          pick_id: string;
          place: Database['public']['Tables']['places']['Row'];
          saved_by_me: boolean;
          slot: number;
          tags: Json;
          tier: Database['public']['Enums']['pick_tier'];
        }[];
      };
      _is_blocked: { Args: { a: string; b: string }; Returns: boolean };
      _list_counts: {
        Args: { p_filter: Json; p_owner: string };
        Returns: {
          final_count: number;
          honorable_count: number;
          last_change: string;
          pick_count: number;
          place_count: number;
        }[];
      };
      _list_pick_ids: { Args: { p_filter: Json; p_owner: string }; Returns: string[] };
      _list_slug_base: { Args: { p_title: string }; Returns: string };
      _normalize_list_filter: { Args: { p: Json }; Returns: Json };
      _own_pick: {
        Args: { p_pick_id: string; p_uid: string };
        Returns: {
          created_at: string;
          dish_id: string;
          id: string;
          note: string | null;
          original_dish_name: string;
          photo_path: string | null;
          slot: number | null;
          tier: Database['public']['Enums']['pick_tier'];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'picks';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      _owner_list: {
        Args: { p_list_id: string };
        Returns: {
          created_at: string;
          filter: Json;
          final_count: number;
          id: string;
          is_active: boolean;
          note: string;
          pick_count: number;
          place_count: number;
          slug: string;
          title: string;
          updated_at: string;
        }[];
      };
      _person_match: {
        Args: { p_display_name: string; p_q: string; p_username: string };
        Returns: number;
      };
      _pick_tags_json: { Args: { p_include_personal: boolean; p_pick_id: string }; Returns: Json };
      _push_still_wanted: { Args: { p_activity: string; p_user: string }; Returns: boolean };
      _push_text: {
        Args: {
          p_actor_name: string;
          p_dish: string;
          p_list_title: string;
          p_other_dish: string;
          p_type: Database['public']['Enums']['activity_type'];
        };
        Returns: {
          body: string;
          title: string;
        }[];
      };
      _report_target_owner: {
        Args: { p_id: string; p_type: Database['public']['Enums']['report_target'] };
        Returns: string;
      };
      _resolve_dish: {
        Args: { p_dish_id: string; p_dish_name: string; p_place_id: string };
        Returns: string;
      };
      _set_pick_tags: {
        Args: { p_personal_tags: string[]; p_pick_id: string; p_tag_ids: string[] };
        Returns: undefined;
      };
      _set_trust: {
        Args: {
          p_level: Database['public']['Enums']['trust_level'];
          p_note?: string;
          p_reason: string;
          p_user: string;
        };
        Returns: undefined;
      };
      _trust_rule_met: { Args: { p_user: string }; Returns: boolean };
      _visible_list: {
        Args: { p_slug: string; p_viewer: string };
        Returns: {
          created_at: string;
          filter: NonNullable<Json>;
          id: string;
          is_active: boolean;
          note: string | null;
          owner_id: string;
          search_key: string;
          slug: string;
          title: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'shared_lists';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      add_pick: {
        Args: {
          p_dish_id: string;
          p_dish_name: string;
          p_note?: string;
          p_personal_tags?: string[];
          p_photo_path?: string;
          p_place_id: string;
          p_replace_slot?: number;
          p_tag_ids?: string[];
          p_tier: Database['public']['Enums']['pick_tier'];
        };
        Returns: {
          created_at: string;
          dish_id: string;
          id: string;
          note: string | null;
          original_dish_name: string;
          photo_path: string | null;
          slot: number | null;
          tier: Database['public']['Enums']['pick_tier'];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'picks';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      apply_tag_vocabulary: { Args: Record<PropertyKey, never>; Returns: undefined };
      block_user: { Args: { p_user_id: string }; Returns: undefined };
      city_fold: { Args: { input: string }; Returns: string };
      city_label: {
        Args: {
          c: Omit<
            Database['public']['Tables']['cities']['Row'],
            Database['public']['Tables']['cities']['ComputedFields']
          >;
        };
        Returns: string;
      };
      claim_geocode_batch: {
        Args: { p_limit?: number };
        Returns: {
          address: string;
          city: string;
          city_lat: number;
          city_lng: number;
          country: string;
          name: string;
          place_id: string;
          postcode: string;
          region: string;
        }[];
      };
      claim_push_batch: {
        Args: { p_limit?: number };
        Returns: {
          activity_id: string;
          attempts: number;
          body: string;
          claimed_at: string | null;
          created_at: string;
          data: NonNullable<Json>;
          id: string;
          not_before: string | null;
          sender: string | null;
          sent_at: string | null;
          status: string;
          title: string;
          user_id: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'push_outbox';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_push_receipts: {
        Args: { p_limit?: number };
        Returns: {
          expo_token: string;
          ticket_id: string;
        }[];
      };
      consume_attestation_challenge: {
        Args: { p_challenge: string; p_user_id: string };
        Returns: boolean;
      };
      count_missing_places: {
        Args: { p_release: string; p_xmax: number; p_xmin: number; p_ymax: number; p_ymin: number };
        Returns: {
          open_total: number;
          would_close: number;
        }[];
      };
      create_custom_place: {
        Args: {
          p_address?: string;
          p_city_id: string;
          p_name: string;
          p_no_fixed_address?: boolean;
        };
        Returns: {
          address: string | null;
          area: string | null;
          category_ids: string[];
          category_labels: string[];
          city: string;
          closed_at: string | null;
          country: string;
          created_at: string;
          created_by: string | null;
          geocode_attempts: number;
          geocode_claimed_at: string | null;
          geocode_status: string;
          geocoded_at: string | null;
          geocoder: string | null;
          id: string;
          last_seen_release: string | null;
          location: unknown;
          location_precision: string;
          merged_into_id: string | null;
          name: string;
          no_fixed_address: boolean;
          postcode: string | null;
          region: string | null;
          search_key: string | null;
          source: Database['public']['Enums']['place_source'];
          source_id: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'places';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_my_profile: {
        Args: { p_display_name: string; p_username: string };
        Returns: {
          affiliation_note: string | null;
          avatar_path: string | null;
          bio: string | null;
          created_at: string;
          display_name: string;
          home_city_id: string | null;
          home_location: unknown;
          home_place_text: string | null;
          id: string;
          is_business_affiliated: boolean;
          onboarded_at: string | null;
          show_home_city: boolean;
          trust_level: Database['public']['Enums']['trust_level'];
          updated_at: string;
          username: string;
          visibility: Database['public']['Enums']['profile_visibility'];
        };
        SetofOptions: {
          from: '*';
          to: 'profiles';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_personal_tag: {
        Args: { p_name: string };
        Returns: {
          aliases: string[];
          created_at: string;
          display_order: number | null;
          id: string;
          is_featured: boolean;
          kind: Database['public']['Enums']['tag_kind'];
          name: string;
          owner_id: string | null;
          slug: string;
        };
        SetofOptions: {
          from: '*';
          to: 'tags';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      demote_pick: {
        Args: { p_pick_id: string };
        Returns: {
          created_at: string;
          dish_id: string;
          id: string;
          note: string | null;
          original_dish_name: string;
          photo_path: string | null;
          slot: number | null;
          tier: Database['public']['Enums']['pick_tier'];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'picks';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      dishes_in_view: {
        Args: {
          p_center_lat?: number;
          p_center_lng?: number;
          p_dietary_ids?: string[];
          p_east?: number;
          p_following_only?: boolean;
          p_food_type_ids?: string[];
          p_limit?: number;
          p_north?: number;
          p_place_id?: string;
          p_radius_m?: number;
          p_south?: number;
          p_tier?: Database['public']['Enums']['pick_tier'];
          p_west?: number;
        };
        Returns: {
          best_tier: Database['public']['Enums']['pick_tier'];
          dish_id: string;
          dish_name: string;
          distance_m: number;
          final_count: number;
          honorable_count: number;
          list_count: number;
          people: Json;
          photo_path: string;
          pick_id: string;
          place: Database['public']['Tables']['places']['Row'];
        }[];
      };
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json };
      finish_geocode: {
        Args: {
          p_geocoder?: string;
          p_lat?: number;
          p_lng?: number;
          p_place_id: string;
          p_result: string;
        };
        Returns: string;
      };
      finish_onboarding: {
        Args: Record<PropertyKey, never>;
        Returns: {
          affiliation_note: string | null;
          avatar_path: string | null;
          bio: string | null;
          created_at: string;
          display_name: string;
          home_city_id: string | null;
          home_location: unknown;
          home_place_text: string | null;
          id: string;
          is_business_affiliated: boolean;
          onboarded_at: string | null;
          show_home_city: boolean;
          trust_level: Database['public']['Enums']['trust_level'];
          updated_at: string;
          username: string;
          visibility: Database['public']['Enums']['profile_visibility'];
        };
        SetofOptions: {
          from: '*';
          to: 'profiles';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      finish_push_batch: {
        Args: { p_ids: string[]; p_sender: string; p_status: string };
        Returns: undefined;
      };
      follow_user: {
        Args: { p_user_id: string };
        Returns: Database['public']['Enums']['follow_status'];
      };
      following_feed: {
        Args: { p_before?: string; p_before_key?: string; p_limit?: number };
        Returns: {
          actor_avatar_path: string;
          actor_display_name: string;
          actor_id: string;
          actor_username: string;
          at: string;
          dish_id: string;
          dish_name: string;
          item_key: string;
          kind: string;
          list_count: number;
          note: string;
          other_dish_name: string;
          photo_path: string;
          pick_id: string;
          place: Database['public']['Tables']['places']['Row'];
          saved_by_me: boolean;
          slot: number;
          tags: Json;
          tier: Database['public']['Enums']['pick_tier'];
        }[];
      };
      forget_push_tokens: { Args: { p_tokens: string[] }; Returns: number };
      get_blocked_accounts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_path: string;
          blocked_at: string;
          display_name: string;
          id: string;
          username: string;
        }[];
      };
      get_my_lists: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          filter: Json;
          final_count: number;
          id: string;
          is_active: boolean;
          note: string;
          pick_count: number;
          place_count: number;
          slug: string;
          title: string;
          updated_at: string;
        }[];
      };
      get_my_notifications: {
        Args: { p_before?: string; p_limit?: number };
        Returns: {
          actor_avatar_path: string;
          actor_display_name: string;
          actor_id: string;
          actor_username: string;
          created_at: string;
          dish_name: string;
          id: string;
          list_slug: string;
          list_title: string;
          other_dish_name: string;
          photo_path: string;
          pick_id: string;
          read_at: string;
          request_pending: boolean;
          type: Database['public']['Enums']['activity_type'];
          viewer_follow: string;
        }[];
      };
      get_my_profile: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_path: string;
          bio: string;
          display_name: string;
          home_city_id: string;
          home_city_label: string;
          id: string;
          onboarded_at: string;
          show_home_city: boolean;
          username: string;
          visibility: Database['public']['Enums']['profile_visibility'];
        }[];
      };
      get_my_saves: {
        Args: Record<PropertyKey, never>;
        Returns: {
          dish_id: string;
          dish_name: string;
          distance_m: number;
          photo_path: string;
          place: Database['public']['Tables']['places']['Row'];
          saved_at: string;
          via_pick_id: string;
          via_tier: Database['public']['Enums']['pick_tier'];
          via_user_id: string;
          via_username: string;
        }[];
      };
      get_pick_detail: {
        Args: { p_pick_id: string };
        Returns: {
          created_at: string;
          dish_id: string;
          dish_name: string;
          final_count: number;
          is_mine: boolean;
          list_count: number;
          note: string;
          original_dish_name: string;
          owner_avatar_path: string;
          owner_display_name: string;
          owner_id: string;
          owner_username: string;
          photo_path: string;
          pick_id: string;
          pickers: Json;
          place: Database['public']['Tables']['places']['Row'];
          saved_by_me: boolean;
          slot: number;
          tags: Json;
          tier: Database['public']['Enums']['pick_tier'];
        }[];
      };
      get_place: {
        Args: { p_id: string };
        Returns: {
          address: string | null;
          area: string | null;
          category_ids: string[];
          category_labels: string[];
          city: string;
          closed_at: string | null;
          country: string;
          created_at: string;
          created_by: string | null;
          geocode_attempts: number;
          geocode_claimed_at: string | null;
          geocode_status: string;
          geocoded_at: string | null;
          geocoder: string | null;
          id: string;
          last_seen_release: string | null;
          location: unknown;
          location_precision: string;
          merged_into_id: string | null;
          name: string;
          no_fixed_address: boolean;
          postcode: string | null;
          region: string | null;
          search_key: string | null;
          source: Database['public']['Enums']['place_source'];
          source_id: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'places';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      get_profile: {
        Args: { p_user_id: string };
        Returns: {
          avatar_path: string;
          bio: string;
          can_see_picks: boolean;
          dishes_count: number;
          display_name: string;
          followers_count: number;
          following_count: number;
          follows_viewer: boolean;
          home_city: string;
          id: string;
          is_me: boolean;
          username: string;
          viewer_follow: string;
          visibility: Database['public']['Enums']['profile_visibility'];
        }[];
      };
      get_profile_picks: {
        Args: { p_user_id: string };
        Returns: {
          created_at: string;
          dish_id: string;
          dish_name: string;
          note: string;
          original_dish_name: string;
          photo_path: string;
          pick_id: string;
          place: Json;
          slot: number;
          tags: Json;
          tier: Database['public']['Enums']['pick_tier'];
        }[];
      };
      get_shared_list: {
        Args: { p_slug: string };
        Returns: {
          filter: Json;
          final_count: number;
          honorable_count: number;
          id: string;
          is_active: boolean;
          note: string;
          owner_avatar_path: string;
          owner_display_name: string;
          owner_id: string;
          owner_is_private: boolean;
          owner_username: string;
          pick_count: number;
          place_count: number;
          slug: string;
          title: string;
          updated_at: string;
          viewer_follow_state: string;
          viewer_is_owner: boolean;
        }[];
      };
      get_shared_list_picks: {
        Args: { p_slug: string };
        Returns: {
          can_open: boolean;
          created_at: string;
          dish_id: string;
          dish_name: string;
          note: string;
          original_dish_name: string;
          photo_path: string;
          pick_id: string;
          place: Json;
          saved: boolean;
          slot: number;
          tags: Json;
          tier: Database['public']['Enums']['pick_tier'];
        }[];
      };
      is_username_available: { Args: { p_username: string }; Returns: boolean };
      issue_attestation_challenge: { Args: Record<PropertyKey, never>; Returns: string };
      list_followers: {
        Args: { p_limit?: number; p_offset?: number; p_q?: string; p_user_id: string };
        Returns: {
          avatar_path: string;
          display_name: string;
          follows_viewer: boolean;
          id: string;
          is_me: boolean;
          username: string;
          viewer_follow: string;
        }[];
      };
      list_following: {
        Args: { p_limit?: number; p_offset?: number; p_q?: string; p_user_id: string };
        Returns: {
          avatar_path: string;
          display_name: string;
          follows_viewer: boolean;
          id: string;
          is_me: boolean;
          username: string;
          viewer_follow: string;
        }[];
      };
      mark_missing_places_closed: {
        Args: {
          p_release: string;
          p_release_date: string;
          p_xmax: number;
          p_xmin: number;
          p_ymax: number;
          p_ymin: number;
        };
        Returns: number;
      };
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: undefined };
      mask_place: {
        Args: {
          p: Omit<
            Database['public']['Tables']['places']['Row'],
            Database['public']['Tables']['places']['ComputedFields']
          >;
        };
        Returns: {
          address: string | null;
          area: string | null;
          category_ids: string[];
          category_labels: string[];
          city: string;
          closed_at: string | null;
          country: string;
          created_at: string;
          created_by: string | null;
          geocode_attempts: number;
          geocode_claimed_at: string | null;
          geocode_status: string;
          geocoded_at: string | null;
          geocoder: string | null;
          id: string;
          last_seen_release: string | null;
          location: unknown;
          location_precision: string;
          merged_into_id: string | null;
          name: string;
          no_fixed_address: boolean;
          postcode: string | null;
          region: string | null;
          search_key: string | null;
          source: Database['public']['Enums']['place_source'];
          source_id: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: 'places';
          to: 'places';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      mod_list_reports: {
        Args: { p_limit?: number; p_status?: Database['public']['Enums']['report_status'] };
        Returns: {
          created_at: string;
          details: string;
          id: string;
          owner_username: string;
          reason: Database['public']['Enums']['report_reason'];
          reporter_username: string;
          status: Database['public']['Enums']['report_status'];
          target_id: string;
          target_label: string;
          target_type: Database['public']['Enums']['report_target'];
        }[];
      };
      mod_resolve_report: {
        Args: { p_id: string; p_status: Database['public']['Enums']['report_status'] };
        Returns: undefined;
      };
      mod_set_trust: {
        Args: {
          p_level: Database['public']['Enums']['trust_level'];
          p_note?: string;
          p_username: string;
        };
        Returns: undefined;
      };
      mod_turn_off_list: { Args: { p_slug: string }; Returns: undefined };
      mod_unflag: {
        Args: { p_note?: string; p_username: string };
        Returns: Database['public']['Enums']['trust_level'];
      };
      mod_whois: {
        Args: { p_username: string };
        Returns: {
          created_at: string;
          event_at: string;
          from_level: Database['public']['Enums']['trust_level'];
          note: string;
          reason: string;
          to_level: Database['public']['Enums']['trust_level'];
          trust_level: Database['public']['Enums']['trust_level'];
        }[];
      };
      move_final: {
        Args: { p_pick_id: string; p_to_slot: number };
        Returns: {
          created_at: string;
          dish_id: string;
          id: string;
          note: string | null;
          original_dish_name: string;
          photo_path: string | null;
          slot: number | null;
          tier: Database['public']['Enums']['pick_tier'];
          updated_at: string;
          user_id: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'picks';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      nearby_feed: {
        Args: { p_limit?: number; p_offset?: number };
        Returns: {
          actor_avatar_path: string;
          actor_display_name: string;
          actor_id: string;
          actor_username: string;
          at: string;
          dish_id: string;
          dish_name: string;
          item_key: string;
          kind: string;
          list_count: number;
          note: string;
          other_dish_name: string;
          photo_path: string;
          pick_id: string;
          place: Database['public']['Tables']['places']['Row'];
          saved_by_me: boolean;
          slot: number;
          tags: Json;
          tier: Database['public']['Enums']['pick_tier'];
        }[];
      };
      nearest_city: {
        Args: { lat: number; lng: number };
        Returns: {
          ascii_name: string;
          country: string;
          country_name: string;
          geoname_id: number;
          id: string;
          location: unknown;
          name: string;
          population: number;
          region_code: string | null;
          region_name: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'cities';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      normalize_dish_name: { Args: { input: string }; Returns: string };
      picks_in_view: {
        Args: {
          p_center_lat?: number;
          p_center_lng?: number;
          p_dietary_ids?: string[];
          p_east: number;
          p_following_only?: boolean;
          p_food_type_ids?: string[];
          p_limit?: number;
          p_north: number;
          p_radius_m?: number;
          p_south: number;
          p_tier?: Database['public']['Enums']['pick_tier'];
          p_west: number;
        };
        Returns: {
          address: string;
          area: string;
          best_tier: Database['public']['Enums']['pick_tier'];
          city: string;
          lat: number;
          list_count: number;
          lng: number;
          name: string;
          pick_count: number;
          place_id: string;
          top_dish_name: string;
        }[];
      };
      place_pickers: {
        Args: { p_limit?: number; p_place_id: string };
        Returns: {
          other_count: number;
          people: Json;
        }[];
      };
      place_search_key: { Args: { input: string }; Returns: string };
      popular_places: {
        Args: { p_city_id: string; p_lim?: number };
        Returns: {
          distance_m: number;
          pick_count: number;
          place: Database['public']['Tables']['places']['Row'];
        }[];
      };
      popular_tags: {
        Args: { p_kind: Database['public']['Enums']['tag_kind'] };
        Returns: {
          aliases: string[];
          created_at: string;
          display_order: number | null;
          id: string;
          is_featured: boolean;
          kind: Database['public']['Enums']['tag_kind'];
          name: string;
          owner_id: string | null;
          slug: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'tags';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      promote_pick: {
        Args: { p_pick_id: string; p_replace_slot?: number };
        Returns: {
          created_at: string;
          dish_id: string;
          id: string;
          note: string | null;
          original_dish_name: string;
          photo_path: string | null;
          slot: number | null;
          tier: Database['public']['Enums']['pick_tier'];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'picks';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      push_tokens_for: {
        Args: { p_user_ids: string[] };
        Returns: {
          expo_token: string;
          user_id: string;
        }[];
      };
      record_attestation: {
        Args: { p_key_id?: string; p_platform: string; p_result: string; p_user_id: string };
        Returns: string;
      };
      record_push_tickets: { Args: { p_rows: Json }; Returns: undefined };
      refresh_trust_levels: { Args: Record<PropertyKey, never>; Returns: number };
      register_push_token: { Args: { p_platform: string; p_token: string }; Returns: undefined };
      remove_pick: { Args: { p_pick_id: string }; Returns: undefined };
      report_content: {
        Args: {
          p_details?: string;
          p_reason: Database['public']['Enums']['report_reason'];
          p_target_id: string;
          p_target_type: Database['public']['Enums']['report_target'];
        };
        Returns: string;
      };
      respond_follow_request: {
        Args: { p_accept: boolean; p_follower_id: string };
        Returns: undefined;
      };
      run_cleanup: { Args: Record<PropertyKey, never>; Returns: Json };
      save_dish: { Args: { p_dish_id: string; p_via_pick_id?: string }; Returns: undefined };
      save_list: { Args: { p_slug: string }; Returns: number };
      search_cities: {
        Args: { lim?: number; q: string };
        Returns: {
          ascii_name: string;
          country: string;
          country_name: string;
          geoname_id: number;
          id: string;
          location: unknown;
          name: string;
          population: number;
          region_code: string | null;
          region_name: string | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'cities';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      search_dishes: {
        Args: { p_lat?: number; p_limit?: number; p_lng?: number; p_q: string };
        Returns: {
          best_tier: Database['public']['Enums']['pick_tier'];
          dish_id: string;
          dish_name: string;
          distance_m: number;
          final_count: number;
          honorable_count: number;
          list_count: number;
          people: Json;
          photo_path: string;
          pick_id: string;
          place: Database['public']['Tables']['places']['Row'];
        }[];
      };
      search_people: {
        Args: { p_limit?: number; p_q: string };
        Returns: {
          avatar_path: string;
          display_name: string;
          followers_count: number;
          follows_viewer: boolean;
          id: string;
          is_me: boolean;
          username: string;
          viewer_follow: string;
        }[];
      };
      search_places: {
        Args: { p_lat?: number; p_lim?: number; p_lng?: number; p_q: string };
        Returns: {
          distance_m: number;
          place: Database['public']['Tables']['places']['Row'];
        }[];
      };
      search_shared_lists: {
        Args: { p_limit?: number; p_q: string };
        Returns: {
          owner_id: string;
          owner_username: string;
          pick_count: number;
          slug: string;
          title: string;
        }[];
      };
      search_tags: {
        Args: { p_kind: Database['public']['Enums']['tag_kind']; p_lim?: number; p_q: string };
        Returns: {
          aliases: string[];
          created_at: string;
          display_order: number | null;
          id: string;
          is_featured: boolean;
          kind: Database['public']['Enums']['tag_kind'];
          name: string;
          owner_id: string | null;
          slug: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'tags';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      set_my_home_city: {
        Args: { p_city_id: string };
        Returns: {
          affiliation_note: string | null;
          avatar_path: string | null;
          bio: string | null;
          created_at: string;
          display_name: string;
          home_city_id: string | null;
          home_location: unknown;
          home_place_text: string | null;
          id: string;
          is_business_affiliated: boolean;
          onboarded_at: string | null;
          show_home_city: boolean;
          trust_level: Database['public']['Enums']['trust_level'];
          updated_at: string;
          username: string;
          visibility: Database['public']['Enums']['profile_visibility'];
        };
        SetofOptions: {
          from: '*';
          to: 'profiles';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      share_list: {
        Args: { p_filter: Json; p_note?: string; p_title: string };
        Returns: {
          created_at: string;
          filter: Json;
          final_count: number;
          id: string;
          is_active: boolean;
          note: string;
          pick_count: number;
          place_count: number;
          slug: string;
          title: string;
          updated_at: string;
        }[];
      };
      suggest_dishes: {
        Args: { p_lim?: number; p_place_id: string; p_q: string };
        Returns: {
          dish: Database['public']['Tables']['dishes']['Row'];
          pick_count: number;
        }[];
      };
      suggested_people: {
        Args: { p_limit?: number };
        Returns: {
          avatar_path: string;
          display_name: string;
          follows_viewer: boolean;
          id: string;
          is_me: boolean;
          top_dish: string;
          username: string;
          viewer_follow: string;
        }[];
      };
      tag_slug: { Args: { input: string }; Returns: string };
      unblock_user: { Args: { p_user_id: string }; Returns: undefined };
      unfollow_user: { Args: { p_user_id: string }; Returns: undefined };
      unread_notification_count: { Args: Record<PropertyKey, never>; Returns: number };
      unregister_push_token: { Args: { p_token: string }; Returns: undefined };
      unsave_dish: { Args: { p_dish_id: string }; Returns: undefined };
      update_pick: {
        Args: {
          p_note: string;
          p_personal_tags: string[];
          p_photo_path: string;
          p_pick_id: string;
          p_tag_ids: string[];
        };
        Returns: {
          created_at: string;
          dish_id: string;
          id: string;
          note: string | null;
          original_dish_name: string;
          photo_path: string | null;
          slot: number | null;
          tier: Database['public']['Enums']['pick_tier'];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'picks';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_shared_list: {
        Args: {
          p_clear_note?: boolean;
          p_is_active?: boolean;
          p_list_id: string;
          p_note?: string;
          p_title?: string;
        };
        Returns: {
          created_at: string;
          filter: Json;
          final_count: number;
          id: string;
          is_active: boolean;
          note: string;
          pick_count: number;
          place_count: number;
          slug: string;
          title: string;
          updated_at: string;
        }[];
      };
    };
    Enums: {
      activity_type:
        | 'added_final'
        | 'added_honorable'
        | 'dethroned'
        | 'promoted'
        | 'followed'
        | 'saved_pick'
        | 'saved_from_list'
        | 'follow_requested'
        | 'follow_accepted';
      follow_status: 'active' | 'requested';
      pick_tier: 'final' | 'honorable';
      place_source: 'overture' | 'custom';
      profile_visibility: 'public' | 'private';
      report_reason:
        'spam' | 'offensive' | 'harassment' | 'private_info' | 'undisclosed_owner' | 'other';
      report_status: 'open' | 'actioned' | 'dismissed';
      report_target: 'pick' | 'profile' | 'list' | 'place';
      tag_kind: 'food_type' | 'dietary' | 'personal';
      trust_level: 'new' | 'trusted' | 'flagged';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      activity_type: [
        'added_final',
        'added_honorable',
        'dethroned',
        'promoted',
        'followed',
        'saved_pick',
        'saved_from_list',
        'follow_requested',
        'follow_accepted',
      ],
      follow_status: ['active', 'requested'],
      pick_tier: ['final', 'honorable'],
      place_source: ['overture', 'custom'],
      profile_visibility: ['public', 'private'],
      report_reason: [
        'spam',
        'offensive',
        'harassment',
        'private_info',
        'undisclosed_owner',
        'other',
      ],
      report_status: ['open', 'actioned', 'dismissed'],
      report_target: ['pick', 'profile', 'list', 'place'],
      tag_kind: ['food_type', 'dietary', 'personal'],
      trust_level: ['new', 'trusted', 'flagged'],
    },
  },
} as const;

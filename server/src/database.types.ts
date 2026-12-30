import type { DistanceTier, FareRuleStatus } from "./types.js";

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type TransportTypeRow = {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

type FareRuleRow = {
  id: string;
  transport_type_id: string;
  rule_name: string;
  base_fare: number | null;
  included_distance_km: number | null;
  additional_rate_per_km: number | null;
  distance_tiers: DistanceTier[] | null;
  source_name: string;
  source_url: string;
  effective_date: string;
  expiration_date: string | null;
  status: FareRuleStatus;
  verified_at: string | null;
  created_at: string;
}

type TripRow = {
  id: string;
  transport_type_id: string;
  fare_rule_id: string;
  session_token_hash: string;
  pickup_name: string;
  destination_name: string;
  road_distance_km: number;
  estimated_fare: number;
  actual_fare: number | null;
  fare_rule_snapshot: Record<string, Json>;
  trip_date: string;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      transport_types: Table<
        TransportTypeRow,
        { id?: string; name: string; description?: string | null; is_active?: boolean; created_at?: string }
      >;
      fare_rules: Table<
        FareRuleRow,
        {
          id?: string;
          transport_type_id: string;
          rule_name: string;
          base_fare?: number | null;
          included_distance_km?: number | null;
          additional_rate_per_km?: number | null;
          distance_tiers?: DistanceTier[] | null;
          source_name: string;
          source_url: string;
          effective_date: string;
          expiration_date?: string | null;
          status?: FareRuleStatus;
          verified_at?: string | null;
          created_at?: string;
        }
      >;
      trips: Table<
        TripRow,
        {
          id?: string;
          transport_type_id: string;
          fare_rule_id: string;
          session_token_hash: string;
          pickup_name: string;
          destination_name: string;
          road_distance_km: number;
          estimated_fare: number;
          actual_fare?: number | null;
          fare_rule_snapshot: Json;
          trip_date: string;
          created_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      revise_verified_fare_rule: {
        Args: {
          p_rule_id: string;
          p_rule_name: string;
          p_base_fare: number | null;
          p_included_distance_km: number | null;
          p_additional_rate_per_km: number | null;
          p_distance_tiers: DistanceTier[] | null;
          p_source_name: string;
          p_source_url: string;
          p_effective_date: string;
          p_expiration_date: string | null;
        };
        Returns: FareRuleRow;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

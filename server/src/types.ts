export type FareRuleStatus = "draft" | "verified" | "rejected" | "retired";

export interface TransportType {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export type DistanceTier = {
  upToKm: number | null;
  fare: number;
};

export interface FareRule {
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

export interface Trip {
  id: string;
  transport_type_id: string;
  fare_rule_id: string;
  session_token_hash: string;
  pickup_name: string;
  destination_name: string;
  road_distance_km: number;
  estimated_fare: number;
  actual_fare: number | null;
  fare_rule_snapshot: Record<string, unknown>;
  trip_date: string;
  created_at: string;
}

export interface FareEstimate {
  transportType: Pick<TransportType, "id" | "name">;
  fareRule: FareRule;
  pickup: string;
  destination: string;
  roadDistanceKm: number;
  routeCoordinates: Array<[latitude: number, longitude: number]>;
  estimatedFare: number;
  currency: "PHP";
}

export interface ApiServices {
  searchFareRules(transportTypeId?: string): Promise<Array<{ transportType: TransportType; fareRules: FareRule[] }>>;
  adminListTransportTypes(): Promise<TransportType[]>;
  adminListFareRules(): Promise<FareRule[]>;
  createTransportType(input: { name: string; description?: string | null }): Promise<TransportType>;
  updateTransportType(id: string, input: { name?: string; description?: string | null; isActive?: boolean }): Promise<TransportType>;
  createFareRule(input: FareRuleInput): Promise<FareRule>;
  updateFareRule(id: string, input: FareRulePatch): Promise<FareRule>;
  createEstimate(input: EstimateInput): Promise<FareEstimate>;
  createTrip(input: TripInput, accessToken?: string): Promise<{ trip: Omit<Trip, "session_token_hash">; accessToken?: string }>;
  getTrips(accessToken: string): Promise<Array<Omit<Trip, "session_token_hash">>>;
  updateTripActualFare(tripId: string, accessToken: string, actualFare: number): Promise<TripActualFareUpdate>;
  explainFare(input: ExplanationInput, accessToken?: string): Promise<{ explanation: string; context: Record<string, unknown> }>;
}

export interface TripActualFareUpdate {
  trip: Omit<Trip, "session_token_hash">;
  difference: number;
  comparison: "lower" | "equal" | "higher";
}

export interface FareRuleInput {
  transportTypeId: string;
  ruleName: string;
  baseFare?: number | null;
  includedDistanceKm?: number | null;
  additionalRatePerKm?: number | null;
  distanceTiers?: DistanceTier[] | null;
  sourceName: string;
  sourceUrl: string;
  effectiveDate: string;
  expirationDate?: string | null;
}

export interface FareRulePatch extends Partial<Omit<FareRuleInput, "transportTypeId">> {
  status?: FareRuleStatus;
}

export interface EstimateInput {
  pickup: string;
  destination: string;
  transportTypeId: string;
}

export interface TripInput extends EstimateInput {
  tripDate?: string;
}

export interface ExplanationInput {
  question: string;
  transportTypeId?: string;
  tripId?: string;
}

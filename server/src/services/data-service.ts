import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types.js";
import { ApiError } from "../errors.js";
import { fareRuleCreateSchema } from "../schemas.js";
import type {
  ApiServices,
  EstimateInput,
  ExplanationInput,
  FareEstimate,
  FareRule,
  FareRuleInput,
  FareRulePatch,
  Trip,
  TripActualFareUpdate,
  TripInput,
  TransportType
} from "../types.js";
import { calculateFare } from "./fare-calculator.js";
import { RoutingService } from "./routing-service.js";
import type { ExplanationService } from "./explanation-service.js";
import { hashAnonymousToken, issueAnonymousToken } from "../anonymous-token.js";

type Db = SupabaseClient<Database>;
type FareRuleDbRow = Database["public"]["Tables"]["fare_rules"]["Row"];
type TripDbRow = Database["public"]["Tables"]["trips"]["Row"];

export class FareDataService implements ApiServices {
  constructor(
    private readonly db: Db,
    private readonly routing: RoutingService,
    private readonly explanations: Pick<ExplanationService, "explain">
  ) {}

  async searchFareRules(transportTypeId?: string): Promise<Array<{ transportType: TransportType; fareRules: FareRule[] }>> {
    const today = philippineDate();
    let typesQuery = this.db.from("transport_types").select("*").eq("is_active", true).order("name");
    if (transportTypeId) typesQuery = typesQuery.eq("id", transportTypeId);
    const { data: types, error: typeError } = await typesQuery;
    if (typeError) throw databaseError(typeError);
    if (!types.length) return [];

    const { data: rules, error: ruleError } = await this.db
      .from("fare_rules")
      .select("*")
      .in("transport_type_id", types.map(({ id }) => id))
      .eq("status", "verified")
      .lte("effective_date", today)
      .or(`expiration_date.is.null,expiration_date.gte.${today}`)
      .order("effective_date", { ascending: false });
    if (ruleError) throw databaseError(ruleError);

    return types.map((type) => ({
      transportType: type,
      fareRules: rules.filter((rule) => rule.transport_type_id === type.id)
    }));
  }

  async adminListTransportTypes(): Promise<TransportType[]> {
    const { data, error } = await this.db.from("transport_types").select("*").order("name");
    if (error) throw databaseError(error);
    return data;
  }

  async adminListFareRules(): Promise<FareRule[]> {
    const { data, error } = await this.db.from("fare_rules").select("*").order("created_at", { ascending: false });
    if (error) throw databaseError(error);
    return data;
  }

  async createTransportType(input: { name: string; description?: string | null }): Promise<TransportType> {
    const { data, error } = await this.db
      .from("transport_types")
      .insert({ name: input.name, description: input.description ?? null })
      .select("*")
      .single();
    if (error) throw databaseError(error, "TRANSPORT_TYPE_CREATE_FAILED");
    return data;
  }

  async updateTransportType(
    id: string,
    input: { name?: string; description?: string | null; isActive?: boolean }
  ): Promise<TransportType> {
    const values: Database["public"]["Tables"]["transport_types"]["Update"] = {};
    if (input.name !== undefined) values.name = input.name;
    if (input.description !== undefined) values.description = input.description;
    if (input.isActive !== undefined) values.is_active = input.isActive;
    const { data, error } = await this.db
      .from("transport_types")
      .update(values)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw databaseError(error, "TRANSPORT_TYPE_UPDATE_FAILED");
    if (!data) throw new ApiError(404, "TRANSPORT_TYPE_NOT_FOUND", "Transportation type was not found.");
    return data;
  }

  async createFareRule(input: FareRuleInput): Promise<FareRule> {
    await this.requireActiveTransportType(input.transportTypeId);
    const { data, error } = await this.db
      .from("fare_rules")
      .insert(toFareRuleInsert(input))
      .select("*")
      .single();
    if (error) throw databaseError(error, "FARE_RULE_CREATE_FAILED");
    return data;
  }

  async updateFareRule(id: string, input: FareRulePatch): Promise<FareRule> {
    const existing = await this.getFareRule(id);
    const { status, ...changes } = input;

    if (status !== undefined && Object.keys(changes).length > 0) {
      throw new ApiError(422, "INVALID_RULE_UPDATE", "Update rule details separately from its verification status.");
    }

    if (status === "verified") {
      if (existing.status === "retired") {
        throw new ApiError(422, "INVALID_RULE_STATUS", "A retired fare rule cannot be reactivated; create a new draft instead.");
      }
      const { data, error } = await this.db
        .from("fare_rules")
        .update({ status: "verified", verified_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw databaseError(error, "FARE_RULE_VERIFY_FAILED");
      return data;
    }

    if (status !== undefined) {
      if (existing.status === "verified" && status !== "retired") {
        throw new ApiError(422, "INVALID_RULE_STATUS", "Retire a verified rule instead of removing its verification history.");
      }
      if (existing.status === "retired" && status !== "retired") {
        throw new ApiError(422, "INVALID_RULE_STATUS", "A retired fare rule cannot be reopened.");
      }
      const values: Database["public"]["Tables"]["fare_rules"]["Update"] = {
        status,
        verified_at: status === "retired" ? existing.verified_at : null
      };
      const { data, error } = await this.db
        .from("fare_rules")
        .update(values)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw databaseError(error, "FARE_RULE_STATUS_UPDATE_FAILED");
      return data;
    }

    const merged = validateMergedRule(existing, changes);
    if (existing.status === "verified") {
      if (Object.keys(changes).every((key) => key === "expirationDate")) {
        const { data, error } = await this.db
          .from("fare_rules")
          .update({ expiration_date: merged.expirationDate ?? null })
          .eq("id", id)
          .select("*")
          .single();
        if (error) throw databaseError(error, "FARE_RULE_EXPIRATION_UPDATE_FAILED");
        return data;
      }
      if (merged.effectiveDate <= existing.effective_date) {
        throw new ApiError(422, "INVALID_RULE_REVISION", "A verified rule revision must have a later effective date.");
      }
      const { data, error } = await this.db.rpc("revise_verified_fare_rule", {
        p_rule_id: existing.id,
        p_rule_name: merged.ruleName,
        p_base_fare: merged.baseFare ?? null,
        p_included_distance_km: merged.includedDistanceKm ?? null,
        p_additional_rate_per_km: merged.additionalRatePerKm ?? null,
        p_distance_tiers: merged.distanceTiers ?? null,
        p_source_name: merged.sourceName,
        p_source_url: merged.sourceUrl,
        p_effective_date: merged.effectiveDate,
        p_expiration_date: merged.expirationDate ?? null
      });
      if (error) throw databaseError(error, "FARE_RULE_REVISION_FAILED");
      return data;
    }

    const { data, error } = await this.db
      .from("fare_rules")
      .update(toFareRuleUpdate(merged))
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw databaseError(error, "FARE_RULE_UPDATE_FAILED");
    return data;
  }

  async createEstimate(input: EstimateInput): Promise<FareEstimate> {
    const transportType = await this.requireActiveTransportType(input.transportTypeId);
    const applicable = await this.getApplicableRule(input.transportTypeId);
    const route = await this.routing.getRoadRoute(input.pickup, input.destination);
    return {
      transportType: { id: transportType.id, name: transportType.name },
      fareRule: applicable,
      pickup: input.pickup,
      destination: input.destination,
      roadDistanceKm: route.distanceKm,
      routeCoordinates: route.routeCoordinates,
      estimatedFare: calculateFare(applicable, route.distanceKm),
      currency: "PHP"
    };
  }

  async createTrip(
    input: TripInput,
    sessionAccessToken?: string
  ): Promise<{ trip: Omit<Trip, "session_token_hash">; accessToken?: string }> {
    let tokenHash: string;
    let issuedAccessToken: string | undefined;
    if (sessionAccessToken) {
      tokenHash = hashAnonymousToken(sessionAccessToken);
      await this.requireExistingTripSession(tokenHash);
    } else {
      const issued = issueAnonymousToken();
      tokenHash = issued.tokenHash;
      issuedAccessToken = issued.accessToken;
    }

    const estimate = await this.createEstimate(input);
    const fareRuleSnapshot = {
      id: estimate.fareRule.id,
      ruleName: estimate.fareRule.rule_name,
      baseFare: estimate.fareRule.base_fare,
      includedDistanceKm: estimate.fareRule.included_distance_km,
      additionalRatePerKm: estimate.fareRule.additional_rate_per_km,
      distanceTiers: estimate.fareRule.distance_tiers,
      sourceName: estimate.fareRule.source_name,
      sourceUrl: estimate.fareRule.source_url,
      effectiveDate: estimate.fareRule.effective_date,
      expirationDate: estimate.fareRule.expiration_date,
      verifiedAt: estimate.fareRule.verified_at,
      roadDistanceKm: estimate.roadDistanceKm,
      estimatedFare: estimate.estimatedFare,
      calculationVersion: 1
    };
    const { data, error } = await this.db
      .from("trips")
      .insert({
        transport_type_id: estimate.transportType.id,
        fare_rule_id: estimate.fareRule.id,
        session_token_hash: tokenHash,
        pickup_name: input.pickup,
        destination_name: input.destination,
        road_distance_km: estimate.roadDistanceKm,
        estimated_fare: estimate.estimatedFare,
        actual_fare: null,
        fare_rule_snapshot: fareRuleSnapshot,
        trip_date: input.tripDate ?? new Date().toISOString()
      })
      .select("*")
      .single();
    if (error) throw databaseError(error, "TRIP_CREATE_FAILED");
    return {
      trip: withoutTokenHash(data),
      ...(issuedAccessToken ? { accessToken: issuedAccessToken } : {})
    };
  }

  async getTrips(accessToken: string): Promise<Array<Omit<Trip, "session_token_hash">>> {
    const tokenHash = hashAnonymousToken(accessToken);
    const { data, error } = await this.db
      .from("trips")
      .select("*")
      .eq("session_token_hash", tokenHash)
      .order("trip_date", { ascending: false })
      .limit(100);
    if (error) throw databaseError(error, "TRIP_READ_FAILED");
    return data.map(withoutTokenHash);
  }

  async updateTripActualFare(
    tripId: string,
    accessToken: string,
    actualFare: number
  ): Promise<TripActualFareUpdate> {
    const tokenHash = hashAnonymousToken(accessToken);
    const { data, error } = await this.db
      .from("trips")
      .update({ actual_fare: actualFare })
      .eq("id", tripId)
      .eq("session_token_hash", tokenHash)
      .select("*")
      .single();
    if (error) {
      if (error.code === "PGRST116") {
        throw new ApiError(404, "TRIP_NOT_FOUND", "The requested trip was not found.");
      }
      throw databaseError(error, "TRIP_UPDATE_FAILED");
    }
    if (!data) throw new ApiError(404, "TRIP_NOT_FOUND", "The requested trip was not found.");

    const trip = withoutTokenHash(data);
    const difference = Math.round((actualFare - trip.estimated_fare) * 100) / 100;
    const comparison: "lower" | "equal" | "higher" =
      actualFare < trip.estimated_fare ? "lower"
        : actualFare > trip.estimated_fare ? "higher"
        : "equal";
    return { trip, difference, comparison };
  }

  async explainFare(
    input: ExplanationInput,
    accessToken?: string
  ): Promise<{ explanation: string; context: Record<string, unknown> }> {
    let context: Record<string, unknown>;
    if (input.tripId) {
      if (!accessToken) throw new ApiError(401, "TRIP_ACCESS_REQUIRED", "Trip access is required for this explanation.");
      const trip = await this.getAuthorizedTrip(input.tripId, accessToken);
      context = {
        tripDate: trip.trip_date,
        roadDistanceKm: trip.road_distance_km,
        estimatedFare: trip.estimated_fare,
        actualFare: trip.actual_fare,
        fareRuleSnapshot: trip.fare_rule_snapshot
      };
    } else if (input.transportTypeId) {
      const rule = await this.getApplicableRule(input.transportTypeId);
      context = { fareRule: publicRuleContext(rule) };
    } else {
      const available = await this.searchFareRules();
      context = {
        availableRules: available.flatMap(({ transportType, fareRules }) =>
          fareRules.map((fareRule) => ({
            transportType: transportType.name,
            fareRule: publicRuleContext(fareRule)
          }))
        )
      };
    }

    const explanation = await this.explanations.explain(input.question, context);
    return { explanation, context };
  }

  private async getAuthorizedTrip(id: string, accessToken: string): Promise<Trip> {
    const tokenHash = hashAnonymousToken(accessToken);
    const { data, error } = await this.db
      .from("trips")
      .select("*")
      .eq("id", id)
      .eq("session_token_hash", tokenHash)
      .maybeSingle();
    if (error) throw databaseError(error, "TRIP_READ_FAILED");
    if (!data) throw new ApiError(404, "TRIP_NOT_FOUND", "The requested trip was not found.");
    return data;
  }

  private async requireExistingTripSession(tokenHash: string): Promise<void> {
    const { count, error } = await this.db
      .from("trips")
      .select("id", { count: "exact", head: true })
      .eq("session_token_hash", tokenHash);
    if (error) throw databaseError(error, "TRIP_SESSION_CHECK_FAILED");
    if (!count) throw new ApiError(401, "TRIP_ACCESS_INVALID", "The supplied trip access token is not associated with a saved trip.");
  }

  private async getApplicableRule(transportTypeId: string): Promise<FareRule> {
    const today = philippineDate();
    const { data, error } = await this.db
      .from("fare_rules")
      .select("*")
      .eq("transport_type_id", transportTypeId)
      .eq("status", "verified")
      .lte("effective_date", today)
      .or(`expiration_date.is.null,expiration_date.gte.${today}`)
      .order("effective_date", { ascending: false })
      .limit(2);
    if (error) throw databaseError(error);
    if (!data.length) {
      throw new ApiError(404, "NO_APPLICABLE_FARE_RULE", "No verified fare rule currently applies to this transportation type.");
    }
    if (data.length > 1) {
      throw new ApiError(409, "FARE_RULE_AMBIGUOUS", "More than one verified fare rule applies. Contact an administrator.");
    }
    return data[0];
  }

  private async getFareRule(id: string): Promise<FareRuleDbRow> {
    const { data, error } = await this.db
      .from("fare_rules")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!data) throw new ApiError(404, "FARE_RULE_NOT_FOUND", "Fare rule was not found.");
    return data;
  }

  private async requireActiveTransportType(id: string): Promise<TransportType> {
    const { data, error } = await this.db
      .from("transport_types")
      .select("*")
      .eq("id", id)
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw databaseError(error);
    if (!data) throw new ApiError(404, "TRANSPORT_TYPE_NOT_FOUND", "Active transportation type was not found.");
    return data;
  }
}

function toFareRuleInsert(input: FareRuleInput): Database["public"]["Tables"]["fare_rules"]["Insert"] {
  return {
    transport_type_id: input.transportTypeId,
    rule_name: input.ruleName,
    base_fare: input.baseFare ?? null,
    included_distance_km: input.includedDistanceKm ?? null,
    additional_rate_per_km: input.additionalRatePerKm ?? null,
    distance_tiers: input.distanceTiers ?? null,
    source_name: input.sourceName,
    source_url: input.sourceUrl,
    effective_date: input.effectiveDate,
    expiration_date: input.expirationDate ?? null,
    status: "draft",
    verified_at: null
  };
}

function validateMergedRule(existing: FareRuleDbRow, changes: Omit<FareRulePatch, "status">): FareRuleInput {
  const parsed = fareRuleCreateSchema.safeParse({
    transportTypeId: existing.transport_type_id,
    ruleName: changes.ruleName ?? existing.rule_name,
    baseFare: changes.baseFare !== undefined ? changes.baseFare : existing.base_fare,
    includedDistanceKm: changes.includedDistanceKm !== undefined ? changes.includedDistanceKm : existing.included_distance_km,
    additionalRatePerKm: changes.additionalRatePerKm !== undefined ? changes.additionalRatePerKm : existing.additional_rate_per_km,
    distanceTiers: changes.distanceTiers !== undefined ? changes.distanceTiers : existing.distance_tiers,
    sourceName: changes.sourceName ?? existing.source_name,
    sourceUrl: changes.sourceUrl ?? existing.source_url,
    effectiveDate: changes.effectiveDate ?? existing.effective_date,
    expirationDate: changes.expirationDate !== undefined ? changes.expirationDate : existing.expiration_date
  });
  if (!parsed.success) {
    throw new ApiError(422, "INVALID_RULE_UPDATE", parsed.error.issues[0]?.message ?? "The fare rule update is invalid.");
  }
  return parsed.data;
}

function toFareRuleUpdate(input: FareRuleInput): Database["public"]["Tables"]["fare_rules"]["Update"] {
  return {
    rule_name: input.ruleName,
    base_fare: input.baseFare ?? null,
    included_distance_km: input.includedDistanceKm ?? null,
    additional_rate_per_km: input.additionalRatePerKm ?? null,
    distance_tiers: input.distanceTiers ?? null,
    source_name: input.sourceName,
    source_url: input.sourceUrl,
    effective_date: input.effectiveDate,
    expiration_date: input.expirationDate ?? null
  };
}

function withoutTokenHash(trip: TripDbRow): Omit<Trip, "session_token_hash"> {
  const { session_token_hash: _tokenHash, ...safeTrip } = trip;
  return safeTrip;
}

function publicRuleContext(rule: FareRule): Record<string, unknown> {
  return {
    ruleName: rule.rule_name,
    baseFare: rule.base_fare,
    includedDistanceKm: rule.included_distance_km,
    additionalRatePerKm: rule.additional_rate_per_km,
    distanceTiers: rule.distance_tiers,
    sourceName: rule.source_name,
    effectiveDate: rule.effective_date,
    expirationDate: rule.expiration_date
  };
}

function databaseError(error: { code?: string; message: string }, fallback = "DATABASE_ERROR"): ApiError {
  console.error("Supabase data operation failed.", error.code ?? "UnknownDatabaseError");
  if (error.code === "23505") {
    return new ApiError(409, "DUPLICATE_DATA", "A record with the same unique value already exists.");
  }
  if (error.code === "23P01") {
    return new ApiError(409, "FARE_RULE_DATE_OVERLAP", "The verified fare-rule dates overlap another verified rule.");
  }
  if (error.code === "23503") {
    return new ApiError(422, "RELATED_RECORD_NOT_FOUND", "A referenced record does not exist.");
  }
  if (error.code === "23514") {
    return new ApiError(422, "INVALID_DATA", "The submitted data does not satisfy fare-rule requirements.");
  }
  return new ApiError(500, fallback, "A data service error occurred.");
}

function philippineDate(): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const dateParts = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

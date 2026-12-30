import { z } from "zod";

const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() })
});

export const transportTypeSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable().optional(),
  is_active: z.boolean().optional()
});

export const fareRuleSchema = z.object({
  id: z.string().uuid(),
  transport_type_id: z.string().uuid(),
  rule_name: z.string(),
  base_fare: z.number().nullable(),
  included_distance_km: z.number().nullable(),
  additional_rate_per_km: z.number().nullable(),
  distance_tiers: z.array(z.object({ upToKm: z.number().nullable(), fare: z.number() })).nullable(),
  source_name: z.string(),
  source_url: z.string(),
  effective_date: z.string(),
  expiration_date: z.string().nullable(),
  status: z.enum(["draft", "verified", "rejected", "retired"]),
  verified_at: z.string().nullable().optional()
});

export const fareSearchSchema = z.object({
  transportTypes: z.array(z.object({
    transportType: transportTypeSchema,
    fareRules: z.array(fareRuleSchema)
  }))
});

export const adminTransportTypesSchema = z.object({ transportTypes: z.array(transportTypeSchema) });
export const adminFareRulesSchema = z.object({ fareRules: z.array(fareRuleSchema) });

export const estimateSchema = z.object({
  transportType: z.object({ id: z.string(), name: z.string() }),
  fareRule: fareRuleSchema,
  pickup: z.string(),
  destination: z.string(),
  roadDistanceKm: z.number(),
  routeCoordinates: z.array(z.tuple([z.number(), z.number()])).min(2),
  estimatedFare: z.number(),
  currency: z.literal("PHP"),
  isEstimate: z.literal(true)
});

export const tripResponseSchema = z.object({
  trip: z.object({
    id: z.string().uuid(),
    transport_type_id: z.string().uuid(),
    fare_rule_id: z.string().uuid(),
    pickup_name: z.string(),
    destination_name: z.string(),
    road_distance_km: z.number(),
    estimated_fare: z.number(),
    actual_fare: z.number().nullable(),
    fare_rule_snapshot: z.record(z.string(), z.unknown()),
    trip_date: z.string(),
    created_at: z.string()
  }),
  accessToken: z.string().min(40).optional()
});

export const tripsSchema = z.object({
  trips: z.array(tripResponseSchema.shape.trip)
});

export const tripActualFareUpdateSchema = z.object({
  trip: tripResponseSchema.shape.trip,
  difference: z.number(),
  comparison: z.enum(["lower", "equal", "higher"])
});

export const explanationResponseSchema = z.object({
  explanation: z.string(),
  context: z.record(z.string(), z.unknown())
});

export type TransportType = z.infer<typeof transportTypeSchema>;
export type FareRule = z.infer<typeof fareRuleSchema>;
export type Estimate = z.infer<typeof estimateSchema>;
export type Trip = z.infer<typeof tripResponseSchema.shape.trip>;
export type TripActualFareUpdate = z.infer<typeof tripActualFareUpdateSchema>;
export type FareSearchResult = z.infer<typeof fareSearchSchema>;

export async function updateTripActualFare(tripId: string, actualFare: number, accessToken: string) {
  return apiRequest(
    `/api/trips/${tripId}`,
    tripActualFareUpdateSchema,
    {
      method: "PATCH",
      body: JSON.stringify({ actualFare })
    },
    accessToken
  );
}

export async function apiRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestInit = {},
  accessToken?: string
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(path, { ...options, headers });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The server returned an unreadable response.");
  }

  if (!response.ok) {
    const parsedError = errorSchema.safeParse(payload);
    throw new Error(parsedError.success ? parsedError.data.error.message : "The request could not be completed.");
  }

  const parsed = z.object({ data: schema }).safeParse(payload);
  if (!parsed.success) throw new Error("The server response did not match the expected format.");
  return parsed.data.data;
}

export const emptyDataSchema = z.object({});
export const createdTransportSchema = transportTypeSchema;
export const createdRuleSchema = fareRuleSchema;

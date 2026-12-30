import { describe, expect, it } from "vitest";
import { ApiError } from "../errors.js";
import { calculateFare } from "../services/fare-calculator.js";
import type { FareRule } from "../types.js";

const rule = {
  id: "00000000-0000-4000-8000-000000000001",
  transport_type_id: "00000000-0000-4000-8000-000000000002",
  rule_name: "Made-up rule",
  base_fare: 15,
  included_distance_km: 2,
  additional_rate_per_km: 5.125,
  distance_tiers: null,
  source_name: "Test-only source",
  source_url: "https://example.invalid/rule",
  effective_date: "2026-01-01",
  expiration_date: null,
  status: "verified",
  verified_at: "2026-01-01T00:00:00.000Z",
  created_at: "2026-01-01T00:00:00.000Z"
} satisfies FareRule;

describe("calculateFare", () => {
  it("uses the base fare for distances within the included distance", () => {
    expect(calculateFare(rule, 1.75)).toBe(15);
  });

  it("adds the rate only for distance beyond the included distance and rounds to cents", () => {
    expect(calculateFare(rule, 3)).toBe(20.13);
  });

  it("selects the first matching distance tier", () => {
    const tieredRule = {
      ...rule,
      base_fare: null,
      included_distance_km: null,
      additional_rate_per_km: null,
      distance_tiers: [
        { upToKm: 3, fare: 20 },
        { upToKm: null, fare: 35 }
      ]
    } satisfies FareRule;
    expect(calculateFare(tieredRule, 3)).toBe(20);
    expect(calculateFare(tieredRule, 3.01)).toBe(35);
  });

  it("rejects negative road distance instead of calculating a fare", () => {
    expect(() => calculateFare(rule, -1)).toThrowError(ApiError);
  });
});

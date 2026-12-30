import { describe, expect, it } from "vitest";
import { fareRuleCreateSchema, tripActualFarePatchSchema, tripSchema } from "../schemas.js";

const baseRule = {
  transportTypeId: "00000000-0000-4000-8000-000000000001",
  ruleName: "Made-up base rule",
  baseFare: 10,
  includedDistanceKm: 2,
  additionalRatePerKm: 5,
  sourceName: "Made-up test source",
  sourceUrl: "https://example.invalid/source",
  effectiveDate: "2026-01-01"
};

describe("fare rule input validation", () => {
  it("accepts a source-backed base-plus-distance rule", () => {
    expect(fareRuleCreateSchema.safeParse(baseRule).success).toBe(true);
  });

  it("rejects negative amounts, non-HTTP source URLs, and incomplete formulas", () => {
    expect(fareRuleCreateSchema.safeParse({ ...baseRule, baseFare: -1 }).success).toBe(false);
    expect(fareRuleCreateSchema.safeParse({ ...baseRule, sourceUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(fareRuleCreateSchema.safeParse({ ...baseRule, additionalRatePerKm: undefined }).success).toBe(false);
  });

  it("requires tier limits to be ascending and the final tier to cover the remaining distance", () => {
    const tierRule = {
      ...baseRule,
      baseFare: null,
      includedDistanceKm: null,
      additionalRatePerKm: null,
      distanceTiers: [{ upToKm: 3, fare: 20 }, { upToKm: 2, fare: 30 }]
    };
    expect(fareRuleCreateSchema.safeParse(tierRule).success).toBe(false);
  });

  it("rejects actual fare on trip creation", () => {
    expect(tripSchema.safeParse({
      pickup: "Sample pickup, Ipil",
      destination: "Sample destination, Ipil",
      transportTypeId: baseRule.transportTypeId,
      actualFare: -1
    }).success).toBe(false);
  });

  it("accepts reliable two-decimal actual fares and rejects invalid precision", () => {
    expect(tripActualFarePatchSchema.safeParse({ actualFare: 28 }).success).toBe(true);
    expect(tripActualFarePatchSchema.safeParse({ actualFare: 28.1 }).success).toBe(true);
    expect(tripActualFarePatchSchema.safeParse({ actualFare: 28.10 }).success).toBe(true);
    expect(tripActualFarePatchSchema.safeParse({ actualFare: 28.123 }).success).toBe(false);
    expect(tripActualFarePatchSchema.safeParse({ actualFare: -0.01 }).success).toBe(false);
    expect(tripActualFarePatchSchema.safeParse({ actualFare: 9999999999.99 }).success).toBe(true);
  });
});

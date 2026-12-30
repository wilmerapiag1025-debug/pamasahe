import { describe, expect, it } from "vitest";
import { fareRuleCreateSchema, tripSchema } from "../schemas.js";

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

  it("rejects trip amounts below zero", () => {
    expect(tripSchema.safeParse({
      pickup: "Sample pickup, Ipil",
      destination: "Sample destination, Ipil",
      transportTypeId: baseRule.transportTypeId,
      actualFare: -1
    }).success).toBe(false);
  });
});

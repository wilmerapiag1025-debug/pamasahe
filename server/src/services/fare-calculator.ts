import { ApiError } from "../errors.js";
import type { FareRule } from "../types.js";

export function calculateFare(rule: FareRule, distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new ApiError(422, "INVALID_DISTANCE", "Road distance must be a nonnegative number.");
  }

  let amount: number;
  if (rule.distance_tiers) {
    const selectedTier = rule.distance_tiers.find((tier) => tier.upToKm === null || distanceKm <= tier.upToKm);
    if (!selectedTier) {
      throw new ApiError(500, "INVALID_FARE_RULE", "The selected fare rule has an incomplete distance schedule.");
    }
    amount = selectedTier.fare;
  } else if (
    rule.base_fare !== null
    && rule.included_distance_km !== null
    && rule.additional_rate_per_km !== null
  ) {
    amount = rule.base_fare + Math.max(0, distanceKm - rule.included_distance_km) * rule.additional_rate_per_km;
  } else {
    throw new ApiError(500, "INVALID_FARE_RULE", "The selected fare rule has an invalid calculation formula.");
  }

  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

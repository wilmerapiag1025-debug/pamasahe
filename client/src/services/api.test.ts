import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiRequest, updateTripActualFare } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("returns only data that matches the declared response schema", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ data: { status: "ok" } }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )));
    await expect(apiRequest("/api/health", z.object({ status: z.string() })))
      .resolves.toEqual({ status: "ok" });
  });

  it("surfaces a safe API error message without accepting an invalid envelope", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ error: { code: "NO_APPLICABLE_FARE_RULE", message: "No verified rule applies." } }),
      { status: 404, headers: { "Content-Type": "application/json" } }
    )));
    await expect(apiRequest("/api/fare-estimates", z.object({})))
      .rejects.toThrow("No verified rule applies.");
  });

  it("sends an authenticated actual-fare PATCH request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({
        data: {
          trip: {
            id: "00000000-0000-4000-8000-000000000003",
            transport_type_id: "00000000-0000-4000-8000-000000000001",
            fare_rule_id: "00000000-0000-4000-8000-000000000002",
            pickup_name: "Made-up pickup",
            destination_name: "Made-up destination",
            road_distance_km: 1.5,
            estimated_fare: 20,
            actual_fare: 28.5,
            fare_rule_snapshot: {},
            trip_date: "2026-01-01T00:00:00.000Z",
            created_at: "2026-01-01T00:00:00.000Z"
          },
          difference: 8.5,
          comparison: "higher"
        }
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    ));
    vi.stubGlobal("fetch", fetchMock);

    const result = await updateTripActualFare(
      "00000000-0000-4000-8000-000000000003",
      28.5,
      "A".repeat(43)
    );

    expect(result.trip.actual_fare).toBe(28.5);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/trips/00000000-0000-4000-8000-000000000003",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ actualFare: 28.5 }),
        headers: expect.any(Headers)
      })
    );
  });
});

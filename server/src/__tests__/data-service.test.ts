import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "../database.types.js";
import { issueAnonymousToken } from "../anonymous-token.js";
import { FareDataService } from "../services/data-service.js";
import { RoutingService } from "../services/routing-service.js";
import type { Trip } from "../types.js";

function fakeTrip(id: string, tokenHash: string): Trip {
  return {
    id,
    transport_type_id: "00000000-0000-4000-8000-000000000001",
    fare_rule_id: "00000000-0000-4000-8000-000000000002",
    session_token_hash: tokenHash,
    pickup_name: "Made-up pickup",
    destination_name: "Made-up destination",
    road_distance_km: 1.5,
    estimated_fare: 20,
    actual_fare: 20,
    fare_rule_snapshot: {},
    trip_date: "2026-01-01T00:00:00.000Z",
    created_at: "2026-01-01T00:00:00.000Z"
  };
}

describe("anonymous trip isolation", () => {
  it("queries by the token hash and never returns stored hashes", async () => {
    const firstSession = issueAnonymousToken();
    const secondSession = issueAnonymousToken();
    const rowsByHash = new Map([
      [firstSession.tokenHash, [fakeTrip("00000000-0000-4000-8000-000000000003", firstSession.tokenHash)]],
      [secondSession.tokenHash, [fakeTrip("00000000-0000-4000-8000-000000000004", secondSession.tokenHash)]]
    ]);
    const requestedHashes: string[] = [];
    const fetcher: typeof fetch = vi.fn(async (input) => {
      const url = new URL(String(input));
      const filter = url.searchParams.get("session_token_hash");
      const hash = filter?.replace(/^eq\./, "") ?? "";
      requestedHashes.push(hash);
      return new Response(JSON.stringify(rowsByHash.get(hash) ?? []), {
        status: 200,
        headers: { "Content-Type": "application/json", "Content-Range": "0-0/1" }
      });
    });
    const client = createClient<Database>("http://localhost:54321", "test-only-key", {
      global: { fetch: fetcher },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const service = new FareDataService(
      client,
      new RoutingService(undefined),
      { explain: async () => "" }
    );

    const firstTrips = await service.getTrips(firstSession.accessToken);
    const secondTrips = await service.getTrips(secondSession.accessToken);

    expect(firstTrips.map(({ id }) => id)).toEqual(["00000000-0000-4000-8000-000000000003"]);
    expect(secondTrips.map(({ id }) => id)).toEqual(["00000000-0000-4000-8000-000000000004"]);
    expect(requestedHashes).toEqual([firstSession.tokenHash, secondSession.tokenHash]);
    expect(firstTrips[0]).not.toHaveProperty("session_token_hash");
    expect(secondTrips[0]).not.toHaveProperty("session_token_hash");
  });

  it("updates actual fare only with both trip ID and the SHA-256 token hash", async () => {
    const session = issueAnonymousToken();
    const tripId = "00000000-0000-4000-8000-000000000003";
    const updated = fakeTrip(tripId, session.tokenHash);
    updated.actual_fare = null;
    let patchUrl = "";
    let patchBody = "";
    const fetcher: typeof fetch = vi.fn(async (input, init) => {
      patchUrl = String(input);
      patchBody = typeof init?.body === "string" ? init.body : "";
      return new Response(JSON.stringify({ ...updated, actual_fare: 28.5 }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Content-Range": "0-0/1" }
      });
    });
    const client = createClient<Database>("http://localhost:54321", "test-only-key", {
      global: { fetch: fetcher },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const service = new FareDataService(
      client,
      new RoutingService(undefined),
      { explain: async () => "" }
    );

    const result = await service.updateTripActualFare(tripId, session.accessToken, 28.5);

    expect(patchUrl).toContain(`id=eq.${tripId}`);
    expect(patchUrl).toContain(`session_token_hash=eq.${session.tokenHash}`);
    expect(JSON.parse(patchBody)).toEqual({ actual_fare: 28.5 });
    expect(result.trip.actual_fare).toBe(28.5);
    expect(result.trip).not.toHaveProperty("session_token_hash");
  });

  it("does not update Session A's trip when Session B supplies a valid token", async () => {
    const sessionA = issueAnonymousToken();
    const sessionB = issueAnonymousToken();
    const tripId = "00000000-0000-4000-8000-000000000003";
    const tripA = fakeTrip(tripId, sessionA.tokenHash);
    tripA.actual_fare = null;
    let observedTripId = "";
    let observedHash = "";
    let patchBody = "";

    const fetcher: typeof fetch = vi.fn(async (input, init) => {
      const url = new URL(String(input));
      observedTripId = url.searchParams.get("id")?.replace(/^eq\./, "") ?? "";
      observedHash = url.searchParams.get("session_token_hash")?.replace(/^eq\./, "") ?? "";
      patchBody = typeof init?.body === "string" ? init.body : "";
      const authorized = observedTripId === tripId && observedHash === sessionA.tokenHash;
      return new Response(
        authorized
          ? JSON.stringify({ ...tripA, actual_fare: 28.5 })
          : JSON.stringify({ code: "PGRST116", message: "The result contains 0 rows" }),
        {
        status: authorized ? 200 : 406,
        headers: {
          "Content-Type": "application/json",
          "Content-Range": authorized ? "0-0/1" : "*/0"
        }
      });
    });
    const client = createClient<Database>("http://localhost:54321", "test-only-key", {
      global: { fetch: fetcher },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const service = new FareDataService(
      client,
      new RoutingService(undefined),
      { explain: async () => "" }
    );

    await expect(
      service.updateTripActualFare(tripId, sessionB.accessToken, 28.5)
    ).rejects.toMatchObject({
      status: 404,
      code: "TRIP_NOT_FOUND"
    });

    expect(observedTripId).toBe(tripId);
    expect(observedHash).toBe(sessionB.tokenHash);
    expect(JSON.parse(patchBody)).toEqual({ actual_fare: 28.5 });
    expect(tripA.actual_fare).toBeNull();
  });
});

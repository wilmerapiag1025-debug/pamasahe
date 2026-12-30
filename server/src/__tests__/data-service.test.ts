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
});

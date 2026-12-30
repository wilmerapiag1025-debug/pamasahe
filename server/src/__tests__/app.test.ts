import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { RequestHandler } from "express";
import { createApp } from "../app.js";
import { ApiError } from "../errors.js";
import type { ApiServices } from "../types.js";

function createTestApp() {
  const services: ApiServices = {
    searchFareRules: vi.fn().mockResolvedValue([]),
    adminListTransportTypes: vi.fn().mockResolvedValue([]),
    adminListFareRules: vi.fn().mockResolvedValue([]),
    createTransportType: vi.fn(),
    updateTransportType: vi.fn(),
    createFareRule: vi.fn(),
    updateFareRule: vi.fn(),
    createEstimate: vi.fn(),
    createTrip: vi.fn(),
    getTrips: vi.fn().mockResolvedValue([]),
    updateTripActualFare: vi.fn(),
    explainFare: vi.fn()
  };
  const adminAuth: RequestHandler = (req, _res, next) => {
    if (req.header("authorization") === "Bearer test-admin-token") next();
    else next(new ApiError(401, "ADMIN_AUTH_REQUIRED", "Administrator authentication is required."));
  };
  const passThrough: RequestHandler = (_req, _res, next) => next();
  const app = createApp({
    services,
    adminAuth,
    publicLimit: passThrough,
    aiLimit: passThrough,
    allowedOrigins: ["http://localhost:5173"]
  });
  return { app, services };
}

describe("API routes", () => {
  it("returns a consistent health response", async () => {
    const { app } = createTestApp();
    await request(app).get("/api/health").expect(200, { data: { status: "ok" } });
  });

  it("rejects invalid fare estimate bodies before invoking business services", async () => {
    const { app, services } = createTestApp();
    const responseResult = await request(app)
      .post("/api/fare-estimates")
      .send({ pickup: "", destination: "Somewhere, Ipil", transportTypeId: "not-an-id" })
      .expect(400);

    expect(responseResult.body.error.code).toBe("INVALID_BODY");
    expect(services.createEstimate).not.toHaveBeenCalled();
  });

  it("does not trust an administrator role sent by the browser", async () => {
    const { app, services } = createTestApp();
    await request(app)
      .post("/api/fare-rules")
      .send({ role: "admin" })
      .expect(401);
    expect(services.createFareRule).not.toHaveBeenCalled();
  });

  it("requires a token before retrieving any anonymous trip records", async () => {
    const { app, services } = createTestApp();
    const result = await request(app).get("/api/trips").expect(401);
    expect(result.body.error.code).toBe("TRIP_ACCESS_REQUIRED");
    expect(services.getTrips).not.toHaveBeenCalled();
  });

  it("passes only the supplied bearer credential to the trip service", async () => {
    const { app, services } = createTestApp();
    await request(app)
      .get("/api/trips")
      .set("Authorization", "Bearer test-session-token")
      .expect(200, { data: { trips: [] } });
    expect(services.getTrips).toHaveBeenCalledWith("test-session-token");
  });

  it("requires a token before updating an actual fare", async () => {
    const { app, services } = createTestApp();
    const responseResult = await request(app)
      .patch("/api/trips/00000000-0000-4000-8000-000000000003")
      .send({ actualFare: 28.5 })
      .expect(401);
    expect(responseResult.body.error.code).toBe("TRIP_ACCESS_REQUIRED");
    expect(services.updateTripActualFare).not.toHaveBeenCalled();
  });

  it("passes trip ownership credentials and actual fare to the update service", async () => {
    const { app, services } = createTestApp();
    vi.mocked(services.updateTripActualFare).mockResolvedValue({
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
    });
    await request(app)
      .patch("/api/trips/00000000-0000-4000-8000-000000000003")
      .set("Authorization", "Bearer test-session-token")
      .send({ actualFare: 28.5 })
      .expect(200);
    expect(services.updateTripActualFare).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000003",
      "test-session-token",
      28.5
    );
  });

  it("rejects invalid actual-fare amounts before invoking the service", async () => {
    const { app, services } = createTestApp();
    for (const actualFare of [-1, 28.123, 10000000000]) {
      await request(app)
        .patch("/api/trips/00000000-0000-4000-8000-000000000003")
        .set("Authorization", "Bearer test-session-token")
        .send({ actualFare })
        .expect(400);
    }
    expect(services.updateTripActualFare).not.toHaveBeenCalled();
  });

  it("returns 404 and does not change Session A's trip when Session B attempts an update", async () => {
    const { app, services } = createTestApp();
    const tripA = {
      id: "00000000-0000-4000-8000-000000000003",
      transport_type_id: "00000000-0000-4000-8000-000000000001",
      fare_rule_id: "00000000-0000-4000-8000-000000000002",
      pickup_name: "Session A pickup",
      destination_name: "Session A destination",
      road_distance_km: 1.5,
      estimated_fare: 20,
      actual_fare: null,
      fare_rule_snapshot: {},
      trip_date: "2026-01-01T00:00:00.000Z",
      created_at: "2026-01-01T00:00:00.000Z"
    };
    vi.mocked(services.updateTripActualFare).mockRejectedValue(
      new ApiError(404, "TRIP_NOT_FOUND", "The requested trip was not found.")
    );

    const responseResult = await request(app)
      .patch(`/api/trips/${tripA.id}`)
      .set("Authorization", `Bearer ${"B".repeat(43)}`)
      .send({ actualFare: 28.5 })
      .expect(404);

    expect(responseResult.body.error.code).toBe("TRIP_NOT_FOUND");
    expect(tripA.actual_fare).toBeNull();
    expect(services.updateTripActualFare).toHaveBeenCalledWith(
      tripA.id,
      "B".repeat(43),
      28.5
    );
  });

  it("returns a safe validation error for malformed JSON", async () => {
    const { app } = createTestApp();
    await request(app)
      .post("/api/trips")
      .set("Content-Type", "application/json")
      .send("{")
      .expect(400, { error: { code: "INVALID_JSON", message: "The request body must be valid JSON." } });
  });
});

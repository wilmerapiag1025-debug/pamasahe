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

  it("returns a safe validation error for malformed JSON", async () => {
    const { app } = createTestApp();
    await request(app)
      .post("/api/trips")
      .set("Content-Type", "application/json")
      .send("{")
      .expect(400, { error: { code: "INVALID_JSON", message: "The request body must be valid JSON." } });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiRequest } from "./api";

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
});

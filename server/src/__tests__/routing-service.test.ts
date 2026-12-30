import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../errors.js";
import { RoutingService } from "../services/routing-service.js";

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

describe("RoutingService", () => {
  it("uses an Ipil geocode and road route returned by OpenRouteService", async () => {
    const fetcher = vi.fn<typeof fetch>((input) => {
      const url = String(input);
      if (url.includes("/geocode/search")) {
        return Promise.resolve(response({
          features: [{
            geometry: { coordinates: [122.58, 7.78] },
            properties: { country_a: "PH", locality: "Ipil", county: "Zamboanga Sibugay" }
          }]
        }));
      }
      return Promise.resolve(response({
        features: [{
          geometry: { coordinates: [[122.58, 7.78], [122.59, 7.79]] },
          properties: { summary: { distance: 4.8124 } }
        }]
      }));
    });
    const routing = new RoutingService("test-only-key", fetcher);

    const route = await routing.getRoadRoute("Sample pickup", "Sample destination");
    expect(route.distanceKm).toBe(4.812);
    expect(route.routeCoordinates).toEqual([[7.78, 122.58], [7.79, 122.59]]);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(String(fetcher.mock.calls[2][0])).toContain("/directions/driving-car/geojson");
  });

  it("fails closed when the provider cannot verify a location in Ipil", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(() => Promise.resolve(response({
      features: [{
        geometry: { coordinates: [122.58, 7.78] },
        properties: { country_a: "PH", localadmin: "Alicia" }
      }]
    })));
    const routing = new RoutingService("test-only-key", fetcher);

    await expect(routing.getRoadRoute("Somewhere", "Elsewhere")).rejects.toMatchObject({
      status: 422,
      code: "LOCATION_OUTSIDE_SUPPORTED_AREA"
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("does not substitute straight-line distance when no routing key is configured", async () => {
    const routing = new RoutingService(undefined, vi.fn<typeof fetch>());
    await expect(routing.getRoadRoute("A", "B")).rejects.toThrowError(ApiError);
  });
});

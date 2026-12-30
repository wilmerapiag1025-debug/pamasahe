import { z } from "zod";
import { ApiError } from "../errors.js";

const geocodeResponseSchema = z.object({
  features: z.array(z.object({
    geometry: z.object({
      coordinates: z.tuple([z.number(), z.number()])
    }),
    properties: z.object({
      country_a: z.string().optional(),
      locality: z.string().nullable().optional(),
      localadmin: z.string().nullable().optional(),
      county: z.string().nullable().optional(),
      region: z.string().nullable().optional(),
      borough: z.string().nullable().optional()
    }).passthrough()
  }).passthrough())
});

const routeResponseSchema = z.object({
  features: z.array(z.object({
    geometry: z.object({
      coordinates: z.array(z.tuple([z.number(), z.number()])).min(2)
    }),
    properties: z.object({
      summary: z.object({ distance: z.number().finite().nonnegative() })
    })
  })).min(1)
});

type Coordinates = [longitude: number, latitude: number];

export class RoutingService {
  constructor(
    private readonly apiKey: string | undefined,
    private readonly fetcher: typeof fetch = fetch
  ) {}

  async getRoadRoute(pickup: string, destination: string): Promise<{
    distanceKm: number;
    routeCoordinates: Array<[latitude: number, longitude: number]>;
  }> {
    const apiKey = this.apiKey;
    if (!apiKey) {
      throw new ApiError(503, "ROUTING_UNAVAILABLE", "Road routing is not configured.");
    }

    const [start, end] = await Promise.all([
      this.geocode(pickup, apiKey),
      this.geocode(destination, apiKey)
    ]);

    const payload = await this.fetchJson("https://api.openrouteservice.org/v2/directions/driving-car/geojson", {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ coordinates: [start, end], units: "km" }),
      signal: AbortSignal.timeout(10_000)
    }, "ROUTING_UNAVAILABLE", "A road route could not be calculated right now.", "ROUTING_INVALID_RESPONSE");
    const parsed = routeResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiError(502, "ROUTING_INVALID_RESPONSE", "The routing service returned an unusable route.");
    }
    const route = parsed.data.features[0];
    return {
      distanceKm: Math.round(route.properties.summary.distance * 1000) / 1000,
      routeCoordinates: simplifyCoordinates(route.geometry.coordinates.map(
        ([longitude, latitude]): [number, number] => [latitude, longitude]
      ))
    };
  }

  private async geocode(location: string, apiKey: string): Promise<Coordinates> {
    const url = new URL("https://api.openrouteservice.org/geocode/search");
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("text", `${location}, Ipil, Zamboanga Sibugay, Philippines`);
    url.searchParams.set("boundary.country", "PH");
    url.searchParams.set("size", "5");

    const payload = await this.fetchJson(
      url,
      { signal: AbortSignal.timeout(8_000) },
      "GEOCODING_UNAVAILABLE",
      "Location lookup is unavailable right now.",
      "GEOCODING_INVALID_RESPONSE"
    );
    const parsed = geocodeResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiError(502, "GEOCODING_INVALID_RESPONSE", "The location service returned unusable results.");
    }

    const feature = parsed.data.features.find(({ properties }) => {
      const localAreas = [properties.locality, properties.localadmin, properties.county, properties.borough];
      const provinceAreas = [properties.localadmin, properties.county, properties.region];
      return properties.country_a?.toUpperCase() === "PH"
        && localAreas.some((area) => typeof area === "string" && /\bipil\b/i.test(area))
        && provinceAreas.some((area) => typeof area === "string" && /zamboanga sibugay/i.test(area));
    });

    if (!feature) {
      throw new ApiError(422, "LOCATION_OUTSIDE_SUPPORTED_AREA", "Use a location the routing service identifies within Ipil, Zamboanga Sibugay.");
    }
    return feature.geometry.coordinates;
  }

  private async fetchJson(
    input: string | URL,
    init: RequestInit,
    unavailableCode: string,
    unavailableMessage: string,
    invalidResponseCode: string
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetcher(input, init);
    } catch (error) {
      console.error("OpenRouteService request failed.", error instanceof Error ? error.name : "UnknownError");
      throw new ApiError(503, unavailableCode, unavailableMessage);
    }

    if (!response.ok) {
      console.error("OpenRouteService request failed.", response.status);
      throw new ApiError(503, unavailableCode, unavailableMessage);
    }

    try {
      const payload: unknown = await response.json();
      return payload;
    } catch (error) {
      console.error("OpenRouteService returned invalid JSON.", error instanceof Error ? error.name : "UnknownError");
      throw new ApiError(502, invalidResponseCode, "The routing service returned an unusable response.");
    }
  }
}

function simplifyCoordinates(coordinates: Array<[number, number]>, maxPoints = 200): Array<[number, number]> {
  if (coordinates.length <= maxPoints) return coordinates;
  const interval = Math.ceil((coordinates.length - 1) / (maxPoints - 1));
  const sampled = coordinates.filter((_coordinate, index) => index % interval === 0);
  if (sampled[sampled.length - 1] !== coordinates[coordinates.length - 1]) {
    sampled.push(coordinates[coordinates.length - 1]);
  }
  return sampled;
}

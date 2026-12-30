import cors from "cors";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import type { ApiServices } from "./types.js";
import { ApiError, errorResponse } from "./errors.js";
import {
  estimateSchema,
  explanationSchema,
  fareRuleCreateSchema,
  fareRulePatchSchema,
  fareRuleQuerySchema,
  transportTypeCreateSchema,
  transportTypePatchSchema,
  tripSchema,
  tripActualFarePatchSchema
} from "./schemas.js";

export interface AppDependencies {
  services: ApiServices;
  adminAuth: RequestHandler;
  publicLimit: RequestHandler;
  aiLimit: RequestHandler;
  allowedOrigins: string[];
  production?: boolean;
}

export function createApp(dependencies: AppDependencies) {
  const app = express();
  app.disable("x-powered-by");
  if (dependencies.production) app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({
    origin: dependencies.allowedOrigins,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600
  }));
  app.use(express.json({ limit: "16kb" }));

  app.get("/api/health", (_request, response) => {
    response.json({ data: { status: "ok" } });
  });

  app.get("/api/fare-rules", dependencies.publicLimit, async (request, response) => {
    const query = fareRuleQuerySchema.safeParse(request.query);
    if (!query.success) throw new ApiError(400, "INVALID_QUERY", query.error.issues[0]?.message ?? "The query is invalid.");
    const data = await dependencies.services.searchFareRules(query.data.transportTypeId);
    response.json({ data: { transportTypes: data } });
  });

  app.get("/api/admin/transport-types", dependencies.publicLimit, dependencies.adminAuth, async (_request, response) => {
    const data = await dependencies.services.adminListTransportTypes();
    response.json({ data: { transportTypes: data } });
  });

  app.get("/api/admin/fare-rules", dependencies.publicLimit, dependencies.adminAuth, async (_request, response) => {
    const data = await dependencies.services.adminListFareRules();
    response.json({ data: { fareRules: data } });
  });

  app.post("/api/transport-types", dependencies.publicLimit, dependencies.adminAuth, async (request, response) => {
    const input = transportTypeCreateSchema.safeParse(request.body);
    if (!input.success) throw new ApiError(400, "INVALID_BODY", input.error.issues[0]?.message ?? "The request body is invalid.");
    const data = await dependencies.services.createTransportType(input.data);
    response.status(201).json({ data });
  });

  app.patch("/api/transport-types/:id", dependencies.publicLimit, dependencies.adminAuth, async (request, response) => {
    const id = parseId(request.params.id, "transport type");
    const input = transportTypePatchSchema.safeParse(request.body);
    if (!input.success) throw new ApiError(400, "INVALID_BODY", input.error.issues[0]?.message ?? "The request body is invalid.");
    const data = await dependencies.services.updateTransportType(id, {
      name: input.data.name,
      description: input.data.description,
      isActive: input.data.isActive
    });
    response.json({ data });
  });

  app.post("/api/fare-rules", dependencies.publicLimit, dependencies.adminAuth, async (request, response) => {
    const input = fareRuleCreateSchema.safeParse(request.body);
    if (!input.success) throw new ApiError(400, "INVALID_BODY", input.error.issues[0]?.message ?? "The request body is invalid.");
    const data = await dependencies.services.createFareRule(input.data);
    response.status(201).json({ data });
  });

  app.patch("/api/fare-rules/:id", dependencies.publicLimit, dependencies.adminAuth, async (request, response) => {
    const id = parseId(request.params.id, "fare rule");
    const input = fareRulePatchSchema.safeParse(request.body);
    if (!input.success) throw new ApiError(400, "INVALID_BODY", input.error.issues[0]?.message ?? "The request body is invalid.");
    const data = await dependencies.services.updateFareRule(id, input.data);
    response.json({ data });
  });

  app.post("/api/fare-estimates", dependencies.publicLimit, async (request, response) => {
    const input = estimateSchema.safeParse(request.body);
    if (!input.success) throw new ApiError(400, "INVALID_BODY", input.error.issues[0]?.message ?? "The request body is invalid.");
    const data = await dependencies.services.createEstimate(input.data);
    response.json({ data: { ...data, isEstimate: true } });
  });

  app.post("/api/trips", dependencies.publicLimit, async (request, response) => {
    const input = tripSchema.safeParse(request.body);
    if (!input.success) throw new ApiError(400, "INVALID_BODY", input.error.issues[0]?.message ?? "The request body is invalid.");
    const authorization = request.header("authorization");
    const accessToken = readBearerToken(authorization);
    if (authorization && !accessToken) throw new ApiError(401, "TRIP_ACCESS_INVALID", "The supplied trip access token is invalid.");
    const data = await dependencies.services.createTrip(input.data, accessToken ?? undefined);
    response.status(201).json({ data });
  });

  app.get("/api/trips", dependencies.publicLimit, async (request, response) => {
    const accessToken = readBearerToken(request.header("authorization"));
    if (!accessToken) throw new ApiError(401, "TRIP_ACCESS_REQUIRED", "A trip access token is required.");
    const data = await dependencies.services.getTrips(accessToken);
    response.json({ data: { trips: data } });
  });

  app.patch("/api/trips/:id", dependencies.publicLimit, async (request, response) => {
    const id = parseId(request.params.id, "trip");
    const input = tripActualFarePatchSchema.safeParse(request.body);
    if (!input.success) throw new ApiError(400, "INVALID_BODY", input.error.issues[0]?.message ?? "The request body is invalid.");
    const accessToken = readBearerToken(request.header("authorization"));
    if (!accessToken) throw new ApiError(401, "TRIP_ACCESS_REQUIRED", "A trip access token is required.");
    const data = await dependencies.services.updateTripActualFare(id, accessToken, input.data.actualFare);
    response.json({ data });
  });

  app.post("/api/ai/fare-explanation", dependencies.aiLimit, async (request, response) => {
    const input = explanationSchema.safeParse(request.body);
    if (!input.success) throw new ApiError(400, "INVALID_BODY", input.error.issues[0]?.message ?? "The request body is invalid.");
    const accessToken = readBearerToken(request.header("authorization")) ?? undefined;
    const data = await dependencies.services.explainFare(input.data, accessToken);
    response.json({ data });
  });

  app.use((_request, _response, next) => {
    next(new ApiError(404, "NOT_FOUND", "The requested endpoint was not found."));
  });

  app.use((error: unknown, _request: express.Request, response: express.Response, next: express.NextFunction) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (isJsonParseError(error)) {
      response.status(400).json({ error: { code: "INVALID_JSON", message: "The request body must be valid JSON." } });
      return;
    }
    const result = errorResponse(error);
    if (result.status === 500) console.error("Unhandled API error.");
    response.status(result.status).json(result.body);
  });

  return app;
}

function parseId(value: string | string[] | undefined, label: string): string {
  const parsed = typeof value === "string" ? value : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed)) {
    throw new ApiError(400, "INVALID_ID", `The ${label} id is invalid.`);
  }
  return parsed;
}

function readBearerToken(value: string | undefined): string | null {
  const match = value?.match(/^Bearer\s+([^\s]+)$/i);
  return match?.[1] ?? null;
}

function isJsonParseError(error: unknown): boolean {
  return typeof error === "object"
    && error !== null
    && "type" in error
    && error.type === "entity.parse.failed";
}

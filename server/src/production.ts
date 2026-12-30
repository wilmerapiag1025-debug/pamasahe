import { loadConfig, assertDatabaseConfigured } from "./config/env.js";
import { createAuthClient, createServiceClient } from "./config/supabase.js";
import { createApp } from "./app.js";
import { createAdminAuth } from "./middleware/admin-auth.js";
import { createRateLimits } from "./middleware/rate-limit.js";
import { FareDataService } from "./services/data-service.js";
import { ExplanationService } from "./services/explanation-service.js";
import { RoutingService } from "./services/routing-service.js";

export function createProductionApp() {
  const config = loadConfig();
  assertDatabaseConfigured(config);
  const rateLimits = createRateLimits(config);
  const services = new FareDataService(
    createServiceClient(config),
    new RoutingService(config.OPENROUTESERVICE_API_KEY),
    new ExplanationService(config.OPENAI_API_KEY, config.OPENAI_MODEL)
  );
  const origins = config.CLIENT_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean);

  return createApp({
    services,
    adminAuth: createAdminAuth(createAuthClient(config)),
    publicLimit: rateLimits.public,
    aiLimit: rateLimits.ai,
    allowedOrigins: origins,
    production: config.NODE_ENV === "production"
  });
}

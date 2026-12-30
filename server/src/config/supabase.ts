import { createClient } from "@supabase/supabase-js";
import type { AppConfig } from "./env.js";
import type { Database } from "../database.types.js";
import { ApiError } from "../errors.js";

export function createServiceClient(config: AppConfig) {
  if (!config.SUPABASE_URL || !config.SUPABASE_SERVICE_ROLE_KEY) {
    throw new ApiError(503, "DATABASE_UNAVAILABLE", "The data service is not configured.");
  }
  return createClient<Database>(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export function createAuthClient(config: AppConfig) {
  if (!config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) {
    throw new ApiError(503, "AUTH_UNAVAILABLE", "Administrator authentication is not configured.");
  }
  return createClient<Database>(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

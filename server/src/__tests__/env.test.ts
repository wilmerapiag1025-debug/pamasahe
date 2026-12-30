import { describe, expect, it } from "vitest";
import { loadConfig } from "../config/env.js";

describe("environment configuration", () => {
  it("uses safe local defaults when .env.example's values are left blank", () => {
    const config = loadConfig({
      NODE_ENV: "",
      PORT: "",
      CLIENT_ORIGIN: "",
      SUPABASE_URL: "",
      SUPABASE_ANON_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      OPENROUTESERVICE_API_KEY: "",
      OPENAI_API_KEY: "",
      OPENAI_MODEL: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      VITE_SUPABASE_URL: "",
      VITE_SUPABASE_ANON_KEY: ""
    });
    expect(config.NODE_ENV).toBe("development");
    expect(config.PORT).toBe(3000);
    expect(config.CLIENT_ORIGIN).toBe("http://localhost:5173");
    expect(config.SUPABASE_URL).toBeUndefined();
    expect(config.OPENAI_MODEL).toBe("gpt-4o-mini");
  });
});

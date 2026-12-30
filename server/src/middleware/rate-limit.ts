import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import type { RequestHandler } from "express";
import type { AppConfig } from "../config/env.js";
import { ApiError } from "../errors.js";

type LimitKind = "public" | "ai";

export function createRateLimits(config: AppConfig): Record<LimitKind, RequestHandler> {
  const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = config;
  if (url && token) {
    const redis = new Redis({ url, token });
    const publicLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(60, "1 m"),
      prefix: "pamasahe:public",
      analytics: false
    });
    const aiLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, "1 m"),
      prefix: "pamasahe:ai",
      analytics: false
    });
    return {
      public: upstashMiddleware(publicLimiter),
      ai: upstashMiddleware(aiLimiter)
    };
  }

  if (config.NODE_ENV === "production") {
    throw new Error("Upstash Redis credentials are required for production rate limiting.");
  }

  return {
    public: localLimiter(60),
    ai: localLimiter(10)
  };
}

function upstashMiddleware(limiter: Ratelimit): RequestHandler {
  return async (request, response, next) => {
    try {
      const result = await limiter.limit(request.ip || "unknown");
      if (!result.success) {
        response.setHeader("Retry-After", String(Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))));
        response.status(429).json({
          error: { code: "RATE_LIMITED", message: "Too many requests. Please try again later." }
        });
        return;
      }
      next();
    } catch (error) {
      console.error("Rate-limit store request failed.", error instanceof Error ? error.name : "UnknownError");
      next(new ApiError(503, "RATE_LIMIT_UNAVAILABLE", "Request protection is temporarily unavailable."));
    }
  };
}

function localLimiter(limit: number): RateLimitRequestHandler {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: { code: "RATE_LIMITED", message: "Too many requests. Please try again later." }
      });
    }
  });
}

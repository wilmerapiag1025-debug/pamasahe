import type { RequestHandler } from "express";
import { ApiError } from "../errors.js";

interface AdminAuthVerifier {
  auth: {
    getUser(token: string): Promise<{
      data: { user: { app_metadata: Record<string, unknown> } | null };
      error: { status?: number } | null;
    }>;
  };
}

export function createAdminAuth(client: AdminAuthVerifier): RequestHandler {
  return async (request, _response, next) => {
    const authorization = request.header("authorization");
    const match = authorization?.match(/^Bearer\s+([^\s]+)$/i);
    if (!match) {
      next(new ApiError(401, "ADMIN_AUTH_REQUIRED", "Administrator authentication is required."));
      return;
    }

    const { data, error } = await client.auth.getUser(match[1]);
    if (error) {
      const status = error.status === 401 || error.status === 403 ? 401 : 503;
      const code = status === 401 ? "INVALID_ADMIN_TOKEN" : "AUTH_SERVICE_UNAVAILABLE";
      const message = status === 401
        ? "The administrator token is invalid or expired."
        : "Administrator authentication is temporarily unavailable.";
      next(new ApiError(status, code, message));
      return;
    }

    if (!data.user) {
      next(new ApiError(401, "INVALID_ADMIN_TOKEN", "The administrator token is invalid or expired."));
      return;
    }

    if (data.user.app_metadata.role !== "admin") {
      next(new ApiError(403, "ADMIN_FORBIDDEN", "Administrator access is required."));
      return;
    }

    next();
  };
}

import { createHash, randomBytes } from "node:crypto";
import { ApiError } from "./errors.js";

export function issueAnonymousToken(): { accessToken: string; tokenHash: string } {
  const accessToken = randomBytes(32).toString("base64url");
  return { accessToken, tokenHash: hashAnonymousToken(accessToken) };
}

export function hashAnonymousToken(accessToken: string): string {
  if (!/^[A-Za-z0-9_-]{43}$/.test(accessToken)) {
    throw new ApiError(401, "TRIP_ACCESS_INVALID", "A valid anonymous trip access token is required.");
  }
  return createHash("sha256").update(accessToken).digest("hex");
}

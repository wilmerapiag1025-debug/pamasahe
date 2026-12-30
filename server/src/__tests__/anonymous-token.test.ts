import { describe, expect, it } from "vitest";
import { ApiError } from "../errors.js";
import { hashAnonymousToken, issueAnonymousToken } from "../anonymous-token.js";

describe("anonymous trip access tokens", () => {
  it("issues distinct high-entropy tokens and stores a one-way SHA-256 hash", () => {
    const first = issueAnonymousToken();
    const second = issueAnonymousToken();
    expect(first.accessToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.tokenHash).not.toBe(first.accessToken);
    expect(hashAnonymousToken(first.accessToken)).toBe(first.tokenHash);
    expect(second.accessToken).not.toBe(first.accessToken);
  });

  it("rejects malformed tokens before database lookup", () => {
    expect(() => hashAnonymousToken("not-a-token")).toThrowError(ApiError);
  });
});

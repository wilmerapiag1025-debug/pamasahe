import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createAdminAuth } from "../middleware/admin-auth.js";

function createAuthApp(role: string) {
  const getUser = vi.fn().mockResolvedValue({
    data: { user: { app_metadata: { role } } },
    error: null
  });
  const client = { auth: { getUser } };
  const app = express();
  app.use(express.json());
  app.post("/admin", createAdminAuth(client), (req, res) => {
    res.json({ data: { accepted: true, body: req.body } });
  });
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error && typeof error === "object" && "status" in error && typeof error.status === "number") {
      res.status(error.status).json({ error: { code: "AUTH_ERROR" } });
      return;
    }
    res.status(500).json({ error: { code: "INTERNAL_ERROR" } });
  });
  return { app, getUser };
}

describe("administrator authorization", () => {
  it("uses the verified Supabase app_metadata role rather than the request body", async () => {
    const { app, getUser } = createAuthApp("user");
    await request(app)
      .post("/admin")
      .set("Authorization", "Bearer valid-signed-user-token")
      .send({ role: "admin" })
      .expect(403);
    expect(getUser).toHaveBeenCalledWith("valid-signed-user-token");
  });

  it("allows only a verified administrator claim", async () => {
    const { app, getUser } = createAuthApp("admin");
    await request(app)
      .post("/admin")
      .set("Authorization", "Bearer valid-signed-admin-token")
      .send({})
      .expect(200, { data: { accepted: true, body: {} } });
    expect(getUser).toHaveBeenCalledWith("valid-signed-admin-token");
  });

  it("rejects requests without a bearer token before calling Supabase", async () => {
    const { app, getUser } = createAuthApp("admin");
    await request(app).post("/admin").send({ role: "admin" }).expect(401);
    expect(getUser).not.toHaveBeenCalled();
  });
});

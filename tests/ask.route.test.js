import express from "express";
import request from "supertest";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { createApp } from "../src/api/app.js";
import { createAuthenticate } from "../src/api/middleware/authenticate.js";
import { registerAskRoutes } from "../src/api/routes/ask.js";

vi.mock("../src/agent/ask.js", () => ({
  runAsk: vi.fn()
}));

import { runAsk } from "../src/agent/ask.js";

function askApp() {
  const app = express();
  app.use(express.json());
  app.use(createAuthenticate({ findTeam: async () => ({ id: "t1", slug: "hr", name: "HR" }) }));
  registerAskRoutes(app);
  return app;
}

describe("POST /ask", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 without a key on the full app", async () => {
    const response = await request(createApp()).post("/ask").send({ question: "hello" });
    expect(response.status).toBe(401);
  });

  it("returns answer payload when authenticated", async () => {
    runAsk.mockResolvedValue({
      answer: "24 days [1].",
      citations: [{ sourcePath: "documents/hr/hr_leave_policy_v2.md" }],
      refused: false
    });

    const response = await request(askApp())
      .post("/ask")
      .set("X-Api-Key", "ska_test")
      .send({ question: "annual leave?" });

    expect(response.status).toBe(200);
    expect(response.body.citations).toHaveLength(1);
    expect(runAsk).toHaveBeenCalled();
  });
});
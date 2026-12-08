import { describe, expect, it } from "vitest";
import { buildAuditRecord } from "../src/services/auditRecord.js";

const teamId = "11111111-1111-4111-8111-111111111111";

describe("buildAuditRecord", () => {
  it("keeps the user question and drops nothing else that was allowed", () => {
    const record = buildAuditRecord({
      teamId,
      tool: "search_knowledge",
      query: "Where is the travel policy?",
      outcome: "ok"
    });

    expect(record).toEqual({
      teamId,
      tool: "search_knowledge",
      query: "Where is the travel policy?",
      outcome: "ok"
    });
  });

  it("rejects secrets and document content", () => {
    expect(() => buildAuditRecord({
      teamId,
      tool: "search_knowledge",
      query: "policy",
      outcome: "ok",
      apiKey: "ska_secret"
    })).toThrow(/secrets or document content/);

    expect(() => buildAuditRecord({
      teamId,
      tool: "get_document_section",
      query: "policy",
      outcome: "ok",
      content: "restricted section text"
    })).toThrow(/secrets or document content/);
  });

  it("truncates a long query and allows an unknown caller", () => {
    const record = buildAuditRecord({
      teamId: null,
      tool: "authenticate",
      query: "x".repeat(2500),
      outcome: "unauthorized"
    });

    expect(record.teamId).toBeNull();
    expect(record.query).toHaveLength(2000);
  });
});

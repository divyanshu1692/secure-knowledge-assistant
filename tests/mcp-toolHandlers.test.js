import { describe, expect, it, vi, afterEach } from "vitest";
import { GENERIC_NOT_FOUND_MESSAGE } from "../src/mcp/constants.js";

vi.mock("../src/services/knowledge.js", () => ({
  listSources: vi.fn(),
  getDocumentSection: vi.fn(),
  searchKnowledgeForTeam: vi.fn()
}));

vi.mock("../src/services/audit.js", () => ({
  recordAudit: vi.fn()
}));

import {
  getDocumentSection,
  listSources,
  searchKnowledgeForTeam
} from "../src/services/knowledge.js";
import { recordAudit } from "../src/services/audit.js";
import {
  handleGetDocumentSection,
  handleListSources,
  handleSearchKnowledge
} from "../src/mcp/toolHandlers.js";

const team = { id: "team-uuid", slug: "hr", name: "HR" };

afterEach(() => {
  vi.clearAllMocks();
});

describe("handleSearchKnowledge", () => {
  it("returns generic not-found without leaking restricted docs", async () => {
    searchKnowledgeForTeam.mockResolvedValue([]);

    const result = await handleSearchKnowledge(team, "salary bands");

    expect(result.status).toBe("not_found");
    expect(result.message).toBe(GENERIC_NOT_FOUND_MESSAGE);
    expect(recordAudit).toHaveBeenCalledWith({
      teamId: team.id,
      tool: "search_knowledge",
      query: "salary bands",
      outcome: "not_found"
    });
  });

  it("audits ok when hits are returned", async () => {
    searchKnowledgeForTeam.mockResolvedValue([
      {
        sectionKey: "annual-leave",
        heading: "Annual Leave",
        content: "24 days",
        score: 0.8,
        document: { title: "Leave", sourcePath: "documents/hr/hr_leave_policy_v2.md" }
      }
    ]);

    const result = await handleSearchKnowledge(team, "leave days");
    expect(result.results).toHaveLength(1);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: "ok" })
    );
  });
});

describe("handleGetDocumentSection", () => {
  it("uses the same not-found message for inaccessible sections", async () => {
    getDocumentSection.mockResolvedValue(null);

    const result = await handleGetDocumentSection(team, {
      sourcePath: "documents/hr/hr_salary_bands.md",
      sectionKey: "bands"
    });

    expect(result.message).toBe(GENERIC_NOT_FOUND_MESSAGE);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ tool: "get_document_section", outcome: "not_found" })
    );
  });
});

describe("handleListSources", () => {
  it("audits successful list calls", async () => {
    listSources.mockResolvedValue([{ title: "Handbook" }]);

    const result = await handleListSources(team);

    expect(result.sources).toHaveLength(1);
    expect(recordAudit).toHaveBeenCalledWith({
      teamId: team.id,
      tool: "list_sources",
      query: "",
      outcome: "ok"
    });
  });
});
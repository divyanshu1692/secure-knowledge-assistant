import { describe, expect, it, vi, afterEach } from "vitest";

vi.mock("../src/db/pool.js", () => ({
  pool: {
    query: vi.fn()
  }
}));

vi.mock("../src/services/access.js", () => ({
  listReadableDocuments: vi.fn()
}));

vi.mock("../src/retrieval/search.js", () => ({
  searchKnowledge: vi.fn()
}));

import { pool } from "../src/db/pool.js";
import { listReadableDocuments } from "../src/services/access.js";
import { searchKnowledge } from "../src/retrieval/search.js";
import {
  getDocumentSection,
  listSources,
  searchKnowledgeForTeam
} from "../src/services/knowledge.js";

afterEach(() => {
  vi.resetAllMocks();
});

describe("listSources", () => {
  it("maps readable documents to API shape", async () => {
    listReadableDocuments.mockResolvedValue([
      {
        id: "doc-1",
        title: "Handbook",
        source_path: "documents/general/employee_handbook.md",
        version: "4.0",
        document_date: "2026-01-10",
        team_slug: "general"
      }
    ]);

    const sources = await listSources("team-id");
    expect(sources).toEqual([
      {
        id: "doc-1",
        title: "Handbook",
        sourcePath: "documents/general/employee_handbook.md",
        version: "4.0",
        documentDate: "2026-01-10",
        teamSlug: "general"
      }
    ]);
  });
});

describe("getDocumentSection", () => {
  it("returns null when the section is missing or inaccessible", async () => {
    pool.query.mockResolvedValue({ rowCount: 0, rows: [] });
    const section = await getDocumentSection("team-id", {
      sourcePath: "documents/hr/hr_salary_bands.md",
      sectionKey: "bands"
    });
    expect(section).toBeNull();
  });

  it("returns section metadata when found", async () => {
    pool.query.mockResolvedValue({
      rowCount: 1,
      rows: [
        {
          section_key: "annual-leave",
          heading: "Annual Leave",
          content: "24 days",
          ordinal: 0,
          title: "Leave Policy",
          source_path: "documents/hr/hr_leave_policy_v2.md",
          version: "2.0",
          document_date: "2026-01-15",
          document_team_slug: "hr"
        }
      ]
    });

    const section = await getDocumentSection("team-id", {
      sourcePath: "documents/hr/hr_leave_policy_v2.md",
      sectionKey: "annual-leave"
    });

    expect(section.document.teamSlug).toBe("hr");
    expect(section.content).toBe("24 days");
  });
});

describe("searchKnowledgeForTeam", () => {
  it("maps retrieval hits to citation-friendly objects", async () => {
    searchKnowledge.mockResolvedValue([
      {
        id: "sec-1",
        section_key: "annual-leave",
        heading: "Annual Leave",
        content: "24 days",
        score: 0.9,
        document_id: "doc-1",
        document_title: "Leave Policy",
        source_path: "documents/hr/hr_leave_policy_v2.md",
        version: "2.0",
        document_date: "2026-01-15",
        document_team_slug: "hr"
      }
    ]);

    const hits = await searchKnowledgeForTeam("team-id", "how many leave days");
    expect(hits[0].document.sourcePath).toContain("hr_leave_policy_v2");
    expect(hits[0].score).toBe(0.9);
  });
});
import { describe, expect, it, vi } from "vitest";
import { createAskGraph } from "../src/agent/graph.js";

describe("createAskGraph", () => {
  it("refuses when retrieval stays empty after one rewrite", async () => {
    const search = vi.fn().mockResolvedValue([]);
    const llm = {
      invoke: vi.fn().mockResolvedValue({ content: "paid time off policy" })
    };

    const graph = createAskGraph("team-id", { search, llm });
    const result = await graph.invoke({
      question: "How many vacation days?",
      searchQuery: "How many vacation days?",
      rewriteCount: 0
    });

    expect(result.refused).toBe(true);
    expect(result.answer).toContain("I don't know");
    expect(search).toHaveBeenCalledTimes(2);
    expect(llm.invoke).toHaveBeenCalledTimes(1);
  });

  it("returns citations when retrieval succeeds without rewrite", async () => {
    const search = vi.fn().mockResolvedValue([
      {
        sectionKey: "annual-leave",
        heading: "Annual Leave",
        content: "24 days of paid annual leave",
        score: 0.9,
        document: {
          title: "Leave Policy",
          sourcePath: "documents/hr/hr_leave_policy_v2.md",
          version: "2.0",
          documentDate: "2026-01-15"
        }
      }
    ]);
    const llm = {
      invoke: vi.fn().mockResolvedValue({ content: "You receive 24 days [1]." })
    };

    const graph = createAskGraph("team-id", { search, llm });
    const result = await graph.invoke({
      question: "How many annual leave days?",
      searchQuery: "How many annual leave days?",
      rewriteCount: 0
    });

    expect(result.refused).toBe(false);
    expect(result.citations[0].sourcePath).toContain("hr_leave_policy_v2");
    expect(search).toHaveBeenCalledTimes(1);
    expect(llm.invoke).toHaveBeenCalledTimes(1);
  });
});
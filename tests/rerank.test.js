import { describe, expect, it } from "vitest";
import { rerankSections } from "../src/retrieval/rerank.js";

describe("rerankSections", () => {
  it("prefers sections with lexical overlap when vector distance is close", () => {
    const sections = [
      {
        id: "a",
        heading: "Budget",
        content: "Unrelated topic.",
        distance: 0.2
      },
      {
        id: "b",
        heading: "Annual Leave",
        content: "Full-time employees receive paid annual leave per year.",
        distance: 0.25
      }
    ];

    const ranked = rerankSections("annual leave days", sections, { limit: 1 });
    expect(ranked[0].id).toBe("b");
  });
});
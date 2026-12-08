import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseMarkdownDocument, splitSections } from "../src/retrieval/parseDocument.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("parseMarkdownDocument", () => {
  it("reads frontmatter team all as general and splits leave policy sections", async () => {
    const sourcePath = "documents/hr/hr_leave_policy_v2.md";
    const raw = await fs.readFile(path.join(repoRoot, sourcePath), "utf8");
    const parsed = parseMarkdownDocument(raw, sourcePath);

    expect(parsed.teamSlug).toBe("hr");
    expect(parsed.title).toBe("Leave Policy");
    expect(parsed.version).toBe("2.0");
    expect(parsed.sections.length).toBeGreaterThanOrEqual(4);
    expect(parsed.sections.some((section) => section.heading === "Annual Leave")).toBe(true);
  });

  it("maps team all in frontmatter to general", async () => {
    const sourcePath = "documents/general/employee_handbook.md";
    const raw = await fs.readFile(path.join(repoRoot, sourcePath), "utf8");
    const parsed = parseMarkdownDocument(raw, sourcePath);

    expect(parsed.teamSlug).toBe("general");
    expect(parsed.sections.length).toBeGreaterThan(5);
  });
});

describe("splitSections", () => {
  it("deduplicates section keys", () => {
    const body = "## Policy\none\n## Policy\ntwo\n";
    const sections = splitSections(body);
    expect(sections.map((section) => section.sectionKey)).toEqual(["policy", "policy-2"]);
  });
});
import { describe, expect, it } from "vitest";
import { hashApiKey } from "../src/services/apiKeyHash.js";

describe("hashApiKey", () => {
  it("returns a stable hash that is not the raw key", () => {
    const apiKey = "ska_example_key_value";
    const first = hashApiKey(apiKey);
    const second = hashApiKey(apiKey);

    expect(first).toBe(second);
    expect(first).toHaveLength(64);
    expect(first).not.toContain(apiKey);
  });
});

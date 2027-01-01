import { describe, expect, it } from "vitest";
import { WHITETAIL_KNOWLEDGE, WHITETAIL_SOURCES } from "../species/whitetail";

describe("Bobby Worthington knowledge in Esau's whitetail brain", () => {
  it("names him as a source and cites the key from the text", () => {
    expect(WHITETAIL_SOURCES.worthington04).toMatch(/Worthington/);
    expect(WHITETAIL_KNOWLEDGE).toContain("[worthington04]");
  });
  it("covers his core tactics", () => {
    for (const t of ["inside corner", "stand placement", "wind", "funnel", "woodsmanship", "mock scrape", "sparingly"])
      expect(WHITETAIL_KNOWLEDGE.toLowerCase()).toContain(t);
  });
  it("says what is second-hand", () => {
    expect(WHITETAIL_KNOWLEDGE).toMatch(/second-hand/i);
  });
  it("only cites keys that exist", () => {
    const keys = [...WHITETAIL_KNOWLEDGE.matchAll(/\[([a-z0-9]+)\]/g)].map((m) => m[1]!);
    for (const k of keys) expect(WHITETAIL_SOURCES[k]).toBeDefined();
  });
});

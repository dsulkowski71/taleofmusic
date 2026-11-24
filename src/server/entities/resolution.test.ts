import { describe, expect, it } from "vitest";
import { nameSimilarity, resolveEntity } from "@/server/entities/resolution";

// Synthetic names only — the test data never resembles real catalogue content.
const candidates = [
  { id: "a1", name: "Test Artist One", aliases: ["TA1", "Test Artist 1"] },
  { id: "a2", name: "Another Test Act" },
  { id: "a3", name: "Shared Name" },
  { id: "a4", name: "Shared Name" },
];

describe("nameSimilarity", () => {
  it("is 1 for names equal after normalisation", () => {
    expect(nameSimilarity("Test Ártist", "test-artist")).toBe(1);
  });

  it("is high for small spelling differences and low for different names", () => {
    expect(nameSimilarity("Test Artist One", "Test Artst One")).toBeGreaterThan(0.85);
    expect(nameSimilarity("Test Artist One", "Completely Different")).toBeLessThan(0.3);
  });

  it("is 0 when either side is empty", () => {
    expect(nameSimilarity("", "x")).toBe(0);
  });
});

describe("resolveEntity", () => {
  it("links a unique exact name match", () => {
    expect(resolveEntity("test artist one", candidates)).toEqual({
      decision: "link",
      entityId: "a1",
      via: "name",
    });
  });

  it("links a unique exact alias match", () => {
    expect(resolveEntity("Test-Artist 1", candidates)).toEqual({
      decision: "link",
      entityId: "a1",
      via: "alias",
    });
  });

  it("sends ambiguous exact matches to review instead of picking one", () => {
    const result = resolveEntity("Shared Name", candidates);
    expect(result.decision).toBe("review");
    if (result.decision === "review") {
      expect(result.suggestions.map((s) => s.id).sort()).toEqual(["a3", "a4"]);
    }
  });

  it("sends similar names to review, never links them", () => {
    const result = resolveEntity("Test Artst One", candidates);
    expect(result.decision).toBe("review");
    if (result.decision === "review") {
      expect(result.suggestions[0]).toMatchObject({ id: "a1", reason: "similar_name" });
    }
  });

  it("creates a new entity when nothing is close", () => {
    expect(resolveEntity("Unrelated Collective", candidates)).toEqual({ decision: "new" });
  });

  it("treats empty input as new without matching", () => {
    expect(resolveEntity("  —  ", candidates)).toEqual({ decision: "new" });
  });
});

import { describe, expect, it } from "vitest";
import { autofillPreview, splitPastedInput } from "@/server/import/autofill";
import type { ImportPreview } from "@/server/import/import-service";

const preview: ImportPreview = {
  source: {
    platform: "youtube",
    externalId: "gpeRpg_Sz5Q",
    canonicalUrl: "https://www.youtube.com/watch?v=gpeRpg_Sz5Q",
    title: "Platform Title",
    description: null,
    uploader: null,
    uploaderId: null,
    durationSeconds: null,
    uploadedAt: null,
    thumbnailUrl: null,
    platformTracklist: [],
  },
  proposals: [],
  proposalOrigin: "none",
  proposalAuthor: null,
  notes: [],
  metadataFetched: false,
};

describe("splitPastedInput", () => {
  it("finds the link anywhere in pasted text", () => {
    expect(splitPastedInput("https://youtu.be/abc")).toEqual({
      url: "https://youtu.be/abc",
      text: "",
    });
    const pasted = splitPastedInput(
      "DJ Isaac @ Qlimax 2023\nhttps://www.youtube.com/watch?v=x1 more",
    );
    expect(pasted.url).toBe("https://www.youtube.com/watch?v=x1");
    expect(pasted.text).toContain("DJ Isaac @ Qlimax 2023");
    expect(splitPastedInput("no link here").url).toBeNull();
  });
});

describe("autofillPreview", () => {
  it("uses the pasted title and tracklist", async () => {
    const text = [
      "DJ Isaac @ Qlimax 2023 | Mainstage",
      "Tracklist:",
      "01. Intro | [00:00](https://www.youtube.com/watch?v=gpeRpg_Sz5Q)",
      "02. DJ Isaac - I Want You | [00:20](https://www.youtube.com/watch?v=gpeRpg_Sz5Q&t=20s)",
      "03. Headhunterz - Dragonborn | 03:10",
    ].join("\n");
    const result = await autofillPreview(null, preview, text);
    expect(result.proposalOrigin).toBe("pasted");
    expect(result.proposals).toHaveLength(3);
    expect(result.detected).toMatchObject({
      performers: "DJ Isaac",
      displayTitle: "DJ Isaac - Qlimax 2023",
      occasion: { kind: "festival", festival: "Qlimax", editionYear: "2023", stage: "Mainstage" },
    });
  });

  it("falls back to the platform title", async () => {
    const result = await autofillPreview(
      null,
      { ...preview, source: { ...preview.source, title: "Amelie Lens - Awakenings 2024" } },
      "",
    );
    expect(result.detected.occasion.festival).toBe("Awakenings");
    expect(result.proposalOrigin).toBe("none");
  });
});

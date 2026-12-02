import { describe, expect, it } from "vitest";
import {
  entrySchema,
  isValidDate,
  saveSetSchema,
  setFormSchema,
  splitPerformers,
  cleanPerformer,
} from "@/features/set-editor/schema";

const entry = {
  timestamp: "",
  artist: "A",
  title: "B",
  version: "",
  isId: false,
  verified: false,
  raw: "",
};
const form = {
  displayTitle: "Test Performer – Test Venue",
  performers: "Test Performer",
  performedOn: "",
  entries: [entry],
};

describe("entrySchema", () => {
  it("requires a title unless the row is an ID; the artist may be empty (e.g. Intro)", () => {
    expect(entrySchema.safeParse({ ...entry, title: "" }).success).toBe(false);
    expect(entrySchema.safeParse({ ...entry, artist: "", title: "Intro" }).success).toBe(true);
    expect(entrySchema.safeParse({ ...entry, artist: "", title: "", isId: true }).success).toBe(
      true,
    );
  });

  it("allows a verified row only with an artist and a title, and never as an ID", () => {
    expect(entrySchema.safeParse({ ...entry, verified: true }).success).toBe(true);
    expect(entrySchema.safeParse({ ...entry, verified: true, artist: "" }).success).toBe(false);
    expect(entrySchema.safeParse({ ...entry, verified: true, isId: true }).success).toBe(false);
  });

  it("validates timestamps", () => {
    expect(entrySchema.safeParse({ ...entry, timestamp: "4:35" }).success).toBe(true);
    expect(entrySchema.safeParse({ ...entry, timestamp: "4:75" }).success).toBe(false);
  });

  it("limits field lengths", () => {
    expect(entrySchema.safeParse({ ...entry, title: "x".repeat(301) }).success).toBe(false);
  });
});

describe("setFormSchema", () => {
  it("accepts a valid form", () => {
    expect(setFormSchema.safeParse(form).success).toBe(true);
  });

  it("requires a public name and a performer", () => {
    expect(setFormSchema.safeParse({ ...form, displayTitle: " " }).success).toBe(false);
    expect(setFormSchema.safeParse({ ...form, performers: "" }).success).toBe(false);
  });

  it("only accepts real dates", () => {
    expect(setFormSchema.safeParse({ ...form, performedOn: "2025-02-30" }).success).toBe(false);
    expect(setFormSchema.safeParse({ ...form, performedOn: "2025-02-28" }).success).toBe(true);
  });

  it("limits the tracklist length", () => {
    expect(setFormSchema.safeParse({ ...form, entries: Array(301).fill(entry) }).success).toBe(
      false,
    );
  });
});

describe("saveSetSchema", () => {
  it("only accepts https source URLs and known platforms", () => {
    const source = {
      platform: "mixcloud",
      externalId: "test-dj/test-show",
      canonicalUrl: "https://www.mixcloud.com/test-dj/test-show/",
      title: null,
      description: null,
      uploader: null,
      durationSeconds: null,
      uploadedAt: null,
      thumbnailUrl: null,
    };
    expect(saveSetSchema.safeParse({ source, form }).success).toBe(true);
    expect(
      saveSetSchema.safeParse({ source: { ...source, canonicalUrl: "javascript:alert(1)" }, form })
        .success,
    ).toBe(false);
    expect(
      saveSetSchema.safeParse({ source: { ...source, platform: "vimeo" }, form }).success,
    ).toBe(false);
  });
});

describe("helpers", () => {
  it("splits performers on commas and b2b but keeps duo names", () => {
    expect(splitPerformers("A, B b2b C")).toEqual(["A", "B", "C"]);
    expect(splitPerformers("Above & Beyond")).toEqual(["Above & Beyond"]);
  });

  it("checks calendar dates", () => {
    expect(isValidDate("2024-02-29")).toBe(true);
    expect(isValidDate("2023-02-29")).toBe(false);
    expect(isValidDate("29-02-2024")).toBe(false);
  });
});

describe("occasion", () => {
  const base = {
    displayTitle: "Artist – Festival",
    performers: "Artist",
    performedOn: "",
    entries: [],
  };
  const occasion = {
    kind: "none" as const,
    festival: "",
    editionYear: "",
    editionLabel: "",
    event: "",
    stage: "",
    venue: "",
    city: "",
    country: "",
  };

  it("needs a festival name and year for a festival", () => {
    const missing = setFormSchema.safeParse({
      ...base,
      occasion: { ...occasion, kind: "festival" },
    });
    expect(missing.success).toBe(false);
    const ok = setFormSchema.safeParse({
      ...base,
      occasion: { ...occasion, kind: "festival", festival: "Qlimax", editionYear: "2025" },
    });
    expect(ok.success).toBe(true);
  });

  it("rejects an edition year that contradicts the set date", () => {
    const result = setFormSchema.safeParse({
      ...base,
      performedOn: "2024-11-23",
      occasion: { ...occasion, kind: "festival", festival: "Qlimax", editionYear: "2025" },
    });
    expect(result.success).toBe(false);
  });

  it("needs an event name, and a stage only with a festival or event", () => {
    expect(
      setFormSchema.safeParse({ ...base, occasion: { ...occasion, kind: "event" } }).success,
    ).toBe(false);
    expect(
      setFormSchema.safeParse({ ...base, occasion: { ...occasion, stage: "Main" } }).success,
    ).toBe(false);
  });

  it("needs a venue name before city or country, and a two-letter country", () => {
    expect(
      setFormSchema.safeParse({ ...base, occasion: { ...occasion, city: "Amsterdam" } }).success,
    ).toBe(false);
    expect(
      setFormSchema.safeParse({
        ...base,
        occasion: { ...occasion, venue: "Ziggo Dome", country: "NLD" },
      }).success,
    ).toBe(false);
    expect(
      setFormSchema.safeParse({
        ...base,
        occasion: { ...occasion, venue: "Ziggo Dome", country: "NL" },
      }).success,
    ).toBe(true);
  });
});

describe("performer names read from set titles", () => {
  it("keeps the artist and drops what isn't", () => {
    expect(cleanPerformer("Team Green: Atmozfears")).toBe("Atmozfears");
    expect(cleanPerformer("Ran-D pres. Resonance")).toBe("Ran-D");
    expect(cleanPerformer("takeover Paul Denton")).toBe("Paul Denton");
    expect(cleanPerformer("Nicky Romero PRR715")).toBe("Nicky Romero");
    expect(cleanPerformer("Armin van Buuren #1200")).toBe("Armin van Buuren");
    expect(cleanPerformer("Loudness 2026")).toBeNull();
    expect(cleanPerformer("Mathame WE1")).toBe("Mathame");
    expect(cleanPerformer("19:26")).toBe("19:26");
    expect(cleanPerformer("070 Shake")).toBe("070 Shake");
    expect(cleanPerformer("Above & Beyond")).toBe("Above & Beyond");
  });
});

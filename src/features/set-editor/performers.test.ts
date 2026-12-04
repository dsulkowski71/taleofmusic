import { describe, expect, it } from "vitest";
import { refinePerformers } from "@/features/set-editor/performers";

describe("who played, from the performer part of a title", () => {
  it.each([
    ["538 Dance Department by Armin van Buuren", "", ["Armin van Buuren"]],
    ["Aly & Fila Dan Stone", "", ["Aly & Fila", "Dan Stone"]],
    ["Aly & Fila Year In Review Part 1", "", ["Aly & Fila"]],
    ["Armin van Buuren F2F Giuseppe Ottaviani", "", ["Armin van Buuren", "Giuseppe Ottaviani"]],
    ["Chris Metcalfe.mp4", "", ["Chris Metcalfe"]],
    ["Dombresky Presents", "", ["Dombresky"]],
    ["Frontliner & Phuture Noize", "", ["Frontliner", "Phuture Noize"]],
    ["Global DJ", "Global DJ - World Tour: Eden Ibiza by Markus Schulz 2026", ["Markus Schulz"]],
    [
      "I AM HARDSTYLE Radio",
      "I AM HARDSTYLE Radio - Episode 160 by Brennan Heart",
      ["Brennan Heart"],
    ],
    ["Circo Loco Radio 159", "Circo Loco Radio 159 - Michael Bibi 2020", ["Michael Bibi"]],
    ["The Long Weekend", "The Long Weekend - Independence Day 2026", []],
    ["Aly & Fila", "", ["Aly & Fila"]],
    ["Matisse & Sadko", "", ["Matisse & Sadko"]],
    ["Swedish House Mafia", "", ["Swedish House Mafia"]],
    ["Tale Of Us", "", ["Tale Of Us"]],
  ])("%s", (performers, title, expected) => {
    expect(refinePerformers(performers, title)).toEqual(expected);
  });
});

describe("public names without repeats", () => {
  it("drops the performers named again after the dash", async () => {
    const { tidyDisplayTitle } = await import("@/features/set-editor/detect");
    expect(tidyDisplayTitle("Brennan Heart - Episode 156 by Brennan Heart by BrennanHeart")).toBe(
      "Brennan Heart - Episode 156",
    );
    expect(tidyDisplayTitle("Paul Oakenfold - Planet Perfecto 839 ft. Paul Oakenfold 2026")).toBe(
      "Paul Oakenfold - Planet Perfecto 839 2026",
    );
    expect(
      tidyDisplayTitle("Martin Garrix b2b Ed Sheeran - Live from FROM Santiago Chile 2026"),
    ).toBe("Martin Garrix b2b Ed Sheeran - Live from Santiago Chile 2026");
    expect(tidyDisplayTitle("Portex - A State of Trance 1303 @astateoftrance")).toBe(
      "Portex - A State of Trance 1303",
    );
  });

  it("reads a radio episode written with a dash", async () => {
    const { detectRadioEpisode } = await import("@/features/set-editor/detect");
    expect(detectRadioEpisode("I AM HARDSTYLE Radio - Episode 160 by Brennan Heart")?.episode).toBe(
      "160",
    );
  });

  it("knows a channel handle written without spaces", () => {
    expect(refinePerformers("Brennan Heart, BrennanHeart")).toEqual(["Brennan Heart"]);
  });
});

describe("event names from set titles", () => {
  it("keeps the event, not the venue after @, in normal case", async () => {
    const { detectSetDetails } = await import("@/features/set-editor/detect");
    const read = (title: string, knownFestivals: string[] = []) =>
      detectSetDetails({
        title,
        description: "",
        knownFestivals,
        recordedOn: null,
        channelArtist: null,
      }).displayTitle;
    expect(
      read("NEGITIV b2b SANTØS - VERKNIPT X FACE 2 FACE @ ZIGGO DOME AMSTERDAM NL 2026", [
        "Verknipt",
      ]),
    ).toBe("NEGITIV b2b SANTØS - Verknipt x Face 2 Face 2026");
    expect(read("GROOVETASM - FANTASM GROOVE @ VERKNIPT CROATIA 2026", ["Verknipt"])).toBe(
      "GROOVETASM - Verknipt Croatia 2026",
    );
    expect(read("INNELLEA - CLUB 415 BRASIL 2026")).toBe("INNELLEA - Club 415 Brasil 2026");
    const { tidyDisplayTitle } = await import("@/features/set-editor/detect");
    expect(tidyDisplayTitle("Martin Garrix b2b ED SHEERAN - Live from SANTIAGO CHILE 2026")).toBe(
      "Martin Garrix b2b ED SHEERAN - Live from Santiago Chile 2026",
    );
  });
});

describe("names fixed while the set is read", () => {
  it("takes the performer from the other part, drops set words, keeps show spellings", async () => {
    const { detectSetDetails, tidyDisplayTitle } = await import("@/features/set-editor/detect");
    const read = (title: string) =>
      detectSetDetails({
        title,
        description: "",
        knownFestivals: [],
        recordedOn: null,
        channelArtist: null,
      }).displayTitle;
    expect(read("Liquicity Festival 2026 | Aktive")).toBe("Aktive - Liquicity Festival 2026");
    expect(refinePerformers("Craig Connelly, vinyl")).toEqual(["Craig Connelly"]);
    expect(tidyDisplayTitle("Brennan Heart - I AM HARDSTYLE RADIO 155")).toBe(
      "Brennan Heart - I AM HARDSTYLE Radio 155",
    );
  });
});

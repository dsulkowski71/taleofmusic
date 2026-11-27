import { describe, expect, it } from "vitest";
import { detectSetDetails, findDate } from "@/features/set-editor/detect";

const detect = (title: string, description = "", knownFestivals: string[] = []) =>
  detectSetDetails({ title, description, knownFestivals });

describe("detectSetDetails", () => {
  it("reads performer and event from “Performer @ Event”", () => {
    const result = detect("Agents Of Time @ AME Club Brazil 2025");
    expect(result).toMatchObject({
      performers: "Agents Of Time",
      displayTitle: "Agents Of Time - AME Club Brazil 2025",
      performedOn: "",
      occasion: { kind: "event", event: "AME Club Brazil" },
    });
  });

  it("recognises festivals, years, weekends and stages", () => {
    expect(detect("Charlotte de Witte | Tomorrowland Belgium 2025 | W2").occasion).toMatchObject({
      kind: "festival",
      festival: "Tomorrowland",
      editionYear: "2025",
      editionLabel: "Weekend 2",
    });
    expect(detect("Charlotte de Witte @ Tomorrowland 2023 - Freedom Stage").occasion).toMatchObject(
      {
        festival: "Tomorrowland",
        stage: "Freedom Stage",
      },
    );
    expect(
      detect("Martin Garrix LIVE @ Ultra Music Festival Miami 2024 (Mainstage)").occasion,
    ).toMatchObject({
      festival: "Ultra Music Festival",
      editionYear: "2024",
      stage: "Mainstage",
    });
    expect(detect("Amelie Lens - Awakenings Festival 2024 | Area V | Full Set")).toMatchObject({
      performers: "Amelie Lens",
      displayTitle: "Amelie Lens - Awakenings 2024",
      occasion: { festival: "Awakenings", stage: "Area V" },
    });
  });

  it("names a set the owner's way: hyphen, Live from/at, no country, the year", () => {
    const result = detect("Massano - Live from Medellín, Colombia (Full DJ Set 2026)");
    expect(result).toMatchObject({
      performers: "Massano",
      displayTitle: "Massano - Live from Medellín 2026",
      occasion: {
        kind: "event",
        event: "Medellín",
        city: "Medellín",
        country: "Colombia",
        venue: "",
      },
    });
    expect(detect("DJ Isaac - Live at Qlimax 2023").displayTitle).toBe(
      "DJ Isaac - Live at Qlimax 2023",
    );
  });

  it("keeps names like DJ Isaac whole and reads b2b sets", () => {
    expect(detect("DJ Isaac - Live at Qlimax 2023").performers).toBe("DJ Isaac");
    expect(detect("Headhunterz vs Wildstylez - Defqon.1 2024").performers).toBe(
      "Headhunterz b2b Wildstylez",
    );
  });

  it("prefers festivals already in the catalogue and accepts “festival” in the name", () => {
    expect(detect("A - Harbour Lights 2025", "", ["Harbour Lights"]).occasion).toMatchObject({
      kind: "festival",
      festival: "Harbour Lights",
    });
    expect(detect("A - Green Valley Festival 2025").occasion.festival).toBe(
      "Green Valley Festival",
    );
  });

  it("uses only full dates and keeps them out of names", () => {
    const result = detect("Anyma - Afterlife Tulum 06.01.2024");
    expect(result.performedOn).toBe("2024-01-06");
    expect(result.occasion.event).toBe("Afterlife Tulum");
    expect(detect("X - Club Night", "Recorded live on July 20, 2025").performedOn).toBe(
      "2025-07-20",
    );
    // A year alone is not a date.
    expect(detect("X - Qlimax 2023").performedOn).toBe("");
  });

  it("reads the place from the title or a Venue line", () => {
    const fromTitle = detect("Adam Beyer @ Drumcode Night, Tobacco Dock London (12 March 2025)");
    expect(fromTitle).toMatchObject({
      performedOn: "2025-03-12",
      occasion: { event: "Drumcode Night", venue: "Tobacco Dock London" },
    });
    expect(detect("X - Club Night", "Venue: Ziggo Dome, Amsterdam").occasion).toMatchObject({
      venue: "Ziggo Dome",
      city: "Amsterdam",
    });
  });

  it("does not invent anything from a title without structure", () => {
    const result = detect("Solomun Boiler Room DJ Set");
    expect(result.performers).toBe("");
    expect(result.occasion.kind).toBe("none");
    expect(result.displayTitle).toBe("Solomun Boiler Room");
    expect(detectSetDetails({ title: null }).found).toEqual([]);
  });

  it("lists what it filled in", () => {
    expect(detect("Amelie Lens - Awakenings 2024 | Area V").found.join(" ")).toMatch(
      /performers.*festival.*stage.*public name/,
    );
  });
});

describe("findDate", () => {
  it("rejects impossible dates", () => {
    expect(findDate("31.02.2024")).toBeNull();
    expect(findDate("2024-13-01")).toBeNull();
    expect(findDate("20th July 2025")).toBe("2025-07-20");
  });
});

describe("detectSetDetails — radio shows and DJ channels", () => {
  it("reads an episode: the guest plays, the show and episode are the event", () => {
    const d = detectSetDetails({
      title: "A State of Trance Episode 1303 - Guest by Portex @astateoftrance 2026",
    });
    expect(d.performers).toBe("Portex");
    expect(d.occasion.event).toBe("A State of Trance 1303");
    expect(d.displayTitle).toBe("Portex - A State of Trance 1303");
  });

  it("falls back to the host and keeps episode numbers written with #", () => {
    expect(detectSetDetails({ title: "PRISMATIC by Tiësto 044" }).displayTitle).toBe(
      "Tiësto - PRISMATIC 044",
    );
    expect(
      detectSetDetails({ title: "DJ ISAAC - HARDSTYLE SESSIONS #207 | NOVEMBER 2026" }).occasion
        .event,
    ).toBe("Hardstyle Sessions 207");
  });

  it("doesn't take the A State of Trance festival for an episode", () => {
    const d = detectSetDetails({
      title: "Armin van Buuren live at A State of Trance 2026 (Rotterdam)",
    });
    expect(d.occasion.kind).toBe("festival");
  });

  it("uses the channel's DJ when the title names nobody", () => {
    const d = detectSetDetails({
      title: "Live @ City Market, Los Angeles | November 2026",
      channelArtist: "Eli Brown",
    });
    expect(d.performers).toBe("Eli Brown");
  });
});

describe("spellArtists", () => {
  it("gives known DJs their own spelling", () => {
    expect(
      detectSetDetails({ title: "DJ ISAAC - HARDSTYLE SESSIONS #207 | NOVEMBER 2026" }).performers,
    ).toBe("DJ Isaac");
    expect(detectSetDetails({ title: "artbat b2b tiesto - Live at Tomorrowland 2026" }).performers).toBe(
      "ARTBAT b2b Tiësto",
    );
  });
});

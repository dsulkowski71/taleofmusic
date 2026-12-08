import { describe, expect, it } from "vitest";
import { cleanCreditName } from "@/features/tracks/credit-cleanup";

describe("cleanCreditName", () => {
  it.each([
    ["GUEST MIX: SUPER8 & TAB: Ronski Speed", "Ronski Speed"],
    ["PROTOCOL SPOTLIGHT: Nicky Romero & FORS", "Nicky Romero & FORS"],
    ["Revealed Radar #1: DEADLINE & Kafall", "DEADLINE & Kafall"],
    ["[ 11:30 ] Simon O'Shine", "Simon O'Shine"],
    ["172: Rennie Foster", "Rennie Foster"],
    ["\u2060 \u2060Matt Darey", "Matt Darey"],
    ["& Layla Benitez", "Layla Benitez"],
    ["Eric Prydz Private", "Eric Prydz"],
    ["Francis Mercier Extended", "Francis Mercier"],
    ["Paul Miller 2008", "Paul Miller"],
  ])("%s → %s", (raw, clean) => {
    expect(cleanCreditName(raw)).toBe(clean);
  });

  it.each(["Be Right There (Original Mix)", "Pray (Sam Lamar Remix)", "Unknown Artist", "Mix 1"])(
    "%s is not a name",
    (raw) => {
      expect(cleanCreditName(raw)).toBeNull();
    },
  );

  it.each([
    "GIA (UK)",
    "Kos:mo",
    "KAS:ST",
    "Re:Locate",
    "2000 and One",
    "Radio Cargo",
    "Tiësto",
    "&ME",
    "Luude & 1991",
    "Nolek (feat. Mathieu Ruz)",
  ])("%s stays as it is", (raw) => {
    expect(cleanCreditName(raw)).toBe(raw);
  });
});

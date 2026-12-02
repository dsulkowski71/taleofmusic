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

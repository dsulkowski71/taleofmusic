import { describe, expect, it } from "vitest";
import { isSameRecording } from "./mixcloud-twin";

describe("isSameRecording", () => {
  it("matches the same episode on Mixcloud", () => {
    expect(
      isSameRecording(
        {
          title: "A State of Trance Episode 1304 - Armin van Buuren f2f Giuseppe Ottaviani",
          durationSeconds: 7200,
        },
        { name: "A State Of Trance 1304 (with Giuseppe Ottaviani)", audio_length: 7180 },
      ),
    ).toBe(true);
  });

  it("refuses another episode, another length or another set", () => {
    expect(
      isSameRecording(
        { title: "A State of Trance Episode 1304", durationSeconds: 7200 },
        { name: "A State of Trance Episode 1303", audio_length: 7200 },
      ),
    ).toBe(false);
    expect(
      isSameRecording(
        { title: "Eli Brown Live @ City Market, Los Angeles", durationSeconds: 10800 },
        { name: "Eli Brown Live @ City Market, Los Angeles", audio_length: 3600 },
      ),
    ).toBe(false);
    expect(
      isSameRecording(
        { title: "Joyhauser - ADE 2026 (LIVE DJ-set) | SLAM!", durationSeconds: 3600 },
        { name: "Amber Broos - ADE 2026 SLAM!", audio_length: 3600 },
      ),
    ).toBe(false);
  });
});

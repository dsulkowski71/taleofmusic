import { describe, expect, it } from "vitest";
import { analyzeComments, crowdByPosition } from "@/features/set-editor/comment-insights";

describe("comment insights", () => {
  it("reads questions, answers and loved moments from times in comments", () => {
    const { moments, answers } = analyzeComments([
      { text: "ID at 22:00?" },
      { text: "anyone know the track at 22:05" },
      { text: "22:00 is Kaskade - Disarm You (Illenium Remix)" },
      { text: "22:00 Kaskade - Disarm You (Illenium Remix) 🔥" },
      { text: "45:12 🔥🔥🔥" },
      { text: "that drop at 1:02:00 gave me goosebumps\n45:12 best moment" },
      { text: "45:12" },
    ]);
    const at = (s: number) => moments.find((m) => m.seconds === s);
    expect(at(1320)).toMatchObject({ asked: 1 });
    expect(at(1325)).toMatchObject({ asked: 1 });
    expect(at(2712)).toMatchObject({ loved: 3 });
    expect(at(3720)).toMatchObject({ loved: 1 });
    expect(answers).toEqual([
      {
        seconds: 1320,
        artist: "Kaskade",
        title: "Disarm You",
        version: "Illenium Remix",
        mentions: 2,
      },
    ]);
  });

  it("ignores comments that are a whole tracklist and times past the end", () => {
    const tracklist = ["00:00 A - B", "03:00 C - D", "06:00 E - F", "09:00 G - H", "12:00 I - J"];
    const { moments, answers } = analyzeComments(
      [{ text: tracklist.join("\n") }, { text: "2:30:00 🔥" }],
      3600,
    );
    expect(moments).toEqual([]);
    expect(answers).toEqual([]);
  });

  it("puts moments on the tracklist row playing at that time", () => {
    const rows = crowdByPosition(
      [
        { position: 1, startSeconds: 0 },
        { position: 2, startSeconds: 1300 },
        { position: 3, startSeconds: 2700 },
      ],
      [
        { seconds: 1320, asked: 2, loved: 0 },
        { seconds: 2712, asked: 0, loved: 3 },
        { seconds: 2800, asked: 0, loved: 1 },
      ],
    );
    expect(rows.get(2)).toEqual({ asked: 2, loved: 0 });
    expect(rows.get(3)).toEqual({ asked: 0, loved: 4 });
    expect(rows.has(1)).toBe(false);
  });
});

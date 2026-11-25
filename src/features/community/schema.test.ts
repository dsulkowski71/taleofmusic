import { describe, expect, it } from "vitest";
import { signUpSchema } from "@/features/accounts/schema";
import { evidenceSchema, moderationSchema, submissionSchema } from "@/features/community/schema";

const setId = "3f2b6a2e-5d1c-4c3b-9a1e-2b7c8d9e0f11";
const base = {
  setId,
  kind: "identification" as const,
  position: 3,
  timestamp: "",
  artist: "DJ Isaac",
  title: "I Want You",
  version: "",
  details: "Played on the label's radio show.",
  evidenceUrl: "",
};

describe("submissionSchema", () => {
  it("accepts a complete ID suggestion", () => {
    expect(submissionSchema.safeParse(base).success).toBe(true);
  });

  it("needs a row, an artist and a title", () => {
    expect(submissionSchema.safeParse({ ...base, position: undefined }).success).toBe(false);
    expect(submissionSchema.safeParse({ ...base, artist: "" }).success).toBe(false);
    expect(submissionSchema.safeParse({ ...base, title: " " }).success).toBe(false);
  });

  it("needs no explanation (the note for the moderator is optional)", () => {
    expect(submissionSchema.safeParse({ ...base, details: "" }).success).toBe(true);
    expect(submissionSchema.safeParse({ ...base, details: undefined }).success).toBe(true);
  });

  it("lets an edit leave artist and title empty (keeps the current ones)", () => {
    const edit = { ...base, kind: "correction" as const, artist: "", title: "", timestamp: "4:10" };
    expect(submissionSchema.safeParse(edit).success).toBe(true);
    expect(submissionSchema.safeParse({ ...edit, position: undefined }).success).toBe(false);
  });

  it("needs a time for a missing track", () => {
    const missing = { ...base, kind: "missing_track" as const, position: undefined };
    expect(submissionSchema.safeParse(missing).success).toBe(false);
    expect(submissionSchema.safeParse({ ...missing, timestamp: "41:20" }).success).toBe(true);
    expect(submissionSchema.safeParse({ ...missing, timestamp: "soon" }).success).toBe(false);
  });

  it("blocks spam patterns: filled honeypot, many links, non-https evidence", () => {
    expect(submissionSchema.safeParse({ ...base, website: "http://spam.example" }).success).toBe(
      false,
    );
    expect(
      submissionSchema.safeParse({
        ...base,
        details: "Links: https://a.x https://b.x https://c.x",
      }).success,
    ).toBe(false);
    expect(
      submissionSchema.safeParse({ ...base, evidenceUrl: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(submissionSchema.safeParse({ ...base, evidenceUrl: "http://example.com" }).success).toBe(
      false,
    );
    expect(
      submissionSchema.safeParse({ ...base, evidenceUrl: "https://example.com/track" }).success,
    ).toBe(true);
  });
});

describe("evidenceSchema", () => {
  it("needs a link or a note", () => {
    const id = { submissionId: setId };
    expect(evidenceSchema.safeParse({ ...id, url: "", note: "" }).success).toBe(false);
    expect(
      evidenceSchema.safeParse({ ...id, url: "", note: "Heard it on the label's radio show" })
        .success,
    ).toBe(true);
  });
});

describe("moderationSchema", () => {
  const item = { submissionId: setId, note: "" };
  it("requires a note when rejecting or asking for evidence", () => {
    expect(moderationSchema.safeParse({ ...item, action: "reject" }).success).toBe(false);
    expect(
      moderationSchema.safeParse({ ...item, action: "ask_evidence", note: "Which minute?" })
        .success,
    ).toBe(true);
  });
  it("requires the original for duplicates", () => {
    expect(
      moderationSchema.safeParse({ ...item, action: "duplicate", duplicateOfId: "" }).success,
    ).toBe(false);
    expect(
      moderationSchema.safeParse({ ...item, action: "duplicate", duplicateOfId: setId }).success,
    ).toBe(true);
  });
  it("has no action that confirms a track officially", () => {
    expect(moderationSchema.safeParse({ ...item, action: "confirm" }).success).toBe(false);
  });
});

describe("signUpSchema", () => {
  it("normalises the email and checks the password length", () => {
    const parsed = signUpSchema.parse({
      displayName: "Track Hunter",
      email: " Me@Example.COM ",
      password: "long-enough-1",
    });
    expect(parsed.email).toBe("me@example.com");
    expect(
      signUpSchema.safeParse({ displayName: "X", email: "me@example.com", password: "short" })
        .success,
    ).toBe(false);
    expect(
      signUpSchema.safeParse({
        displayName: "<script>",
        email: "me@example.com",
        password: "long-enough-1",
      }).success,
    ).toBe(false);
  });
});

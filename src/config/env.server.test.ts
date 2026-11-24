import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/config/env.server";

describe("parseServerEnv", () => {
  it("accepts PostgreSQL and MySQL connection strings", () => {
    expect(
      parseServerEnv({ DATABASE_URL: "postgresql://user:pass@localhost:5432/taleofmusic" })
        .DATABASE_URL,
    ).toContain("postgresql://");
    expect(
      parseServerEnv({ DATABASE_URL: "mysql://user:pass@localhost:3306/taleofmusic" }).DATABASE_URL,
    ).toContain("mysql://");
  });

  it("treats an empty DATABASE_URL as not set", () => {
    expect(parseServerEnv({ DATABASE_URL: "" }).DATABASE_URL).toBeUndefined();
  });

  it("rejects other URLs without leaking the value in the error", () => {
    const secret = "https://user:topsecret@example.com";
    expect(() => parseServerEnv({ DATABASE_URL: secret })).toThrow(/DATABASE_URL/);
    expect(() => parseServerEnv({ DATABASE_URL: secret })).not.toThrow(/topsecret/);
  });
});

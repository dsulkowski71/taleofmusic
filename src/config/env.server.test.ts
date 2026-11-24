import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/config/env.server";

describe("parseServerEnv", () => {
  it("accepts PostgreSQL connection strings only", () => {
    expect(
      parseServerEnv({ DATABASE_URL: "postgresql://user:pass@localhost:5432/taleofmusic" })
        .DATABASE_URL,
    ).toContain("postgresql://");
    expect(() =>
      parseServerEnv({ DATABASE_URL: "mysql://user:pass@localhost:3306/taleofmusic" }),
    ).toThrow(/DATABASE_URL/);
  });

  it("treats an empty DATABASE_URL as not set", () => {
    expect(parseServerEnv({ DATABASE_URL: "" }).DATABASE_URL).toBeUndefined();
  });

  it("rejects other URLs without leaking the value in the error", () => {
    const secret = "https://user:topsecret@example.com";
    expect(() => parseServerEnv({ DATABASE_URL: secret })).toThrow(/DATABASE_URL/);
    expect(() => parseServerEnv({ DATABASE_URL: secret })).not.toThrow(/topsecret/);
  });

  it("requires a long admin password and never echoes it", () => {
    expect(() => parseServerEnv({ ADMIN_USERNAME: "editor", ADMIN_PASSWORD: "short" })).toThrow(
      /ADMIN_PASSWORD/,
    );
    expect(() => parseServerEnv({ ADMIN_PASSWORD: "short" })).not.toThrow(/short/);
  });

  it("enables metadata fetching by default and accepts an explicit false", () => {
    expect(parseServerEnv({}).SET_IMPORT_FETCH_ENABLED).toBe(true);
    expect(parseServerEnv({ SET_IMPORT_FETCH_ENABLED: "false" }).SET_IMPORT_FETCH_ENABLED).toBe(
      false,
    );
  });
});

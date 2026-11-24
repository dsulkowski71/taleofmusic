import { describe, expect, it } from "vitest";
import { checkAdminAuthorization } from "@/server/admin/basic-auth";

const credentials = { username: "editor", password: "a-very-long-test-password" };
const header = (value: string) => `Basic ${Buffer.from(value, "utf8").toString("base64")}`;

describe("checkAdminAuthorization", () => {
  it("is disabled when credentials are not configured", () => {
    expect(checkAdminAuthorization(header("editor:x"), {})).toBe("disabled");
    expect(checkAdminAuthorization(header("editor:x"), { username: "editor" })).toBe("disabled");
  });

  it("grants access with the right username and password", () => {
    expect(checkAdminAuthorization(header("editor:a-very-long-test-password"), credentials)).toBe(
      "granted",
    );
  });

  it("allows colons inside the password", () => {
    const withColon = { username: "editor", password: "pass:with:colons-123456" };
    expect(checkAdminAuthorization(header("editor:pass:with:colons-123456"), withColon)).toBe(
      "granted",
    );
  });

  it.each([
    [null],
    [""],
    ["Bearer token"],
    [header("editor")],
    [header("editor:wrong-password")],
    [header("someone:a-very-long-test-password")],
    [header(":")],
  ])("denies %s", (value) => {
    expect(checkAdminAuthorization(value, credentials)).toBe("denied");
  });
});

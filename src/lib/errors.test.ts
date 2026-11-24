import { describe, expect, it } from "vitest";
import { AppError, isAppError, toAppError } from "@/lib/errors";

describe("AppError", () => {
  it("maps the error code to an HTTP status", () => {
    const error = new AppError("NOT_FOUND", "DJ set not found.");
    expect(error.status).toBe(404);
    expect(error.code).toBe("NOT_FOUND");
    expect(isAppError(error)).toBe(true);
  });
});

describe("toAppError", () => {
  it("returns AppError instances unchanged", () => {
    const error = new AppError("CONFLICT", "Already exists.");
    expect(toAppError(error)).toBe(error);
  });

  it("hides unknown error details behind a generic message", () => {
    const original = new Error("connection string leaked: postgres://secret");
    const error = toAppError(original);
    expect(error.code).toBe("INTERNAL_ERROR");
    expect(error.status).toBe(500);
    expect(error.message).not.toContain("secret");
    expect(error.cause).toBe(original);
  });
});

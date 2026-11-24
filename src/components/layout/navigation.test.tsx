import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { isActivePath, MainNav } from "@/components/layout/main-nav";
import { MobileNav } from "@/components/layout/mobile-nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/sets/some-set" }));

describe("isActivePath", () => {
  it("matches the section and pages inside it only", () => {
    expect(isActivePath("/sets", "/sets")).toBe(true);
    expect(isActivePath("/sets/some-set", "/sets")).toBe(true);
    expect(isActivePath("/setsx", "/sets")).toBe(false);
    expect(isActivePath("/", "/sets")).toBe(false);
  });
});

describe("MainNav", () => {
  it("lists all sections and marks the current one", () => {
    render(<MainNav />);
    const nav = screen.getByRole("navigation", { name: "Main", hidden: true });
    for (const name of ["Discover", "DJ Sets", "Artists", "Festivals", "Tracks", "ID Hunter"]) {
      expect(nav).toHaveTextContent(name);
    }
    expect(screen.getByRole("link", { name: "DJ Sets", hidden: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("MobileNav", () => {
  it("opens and closes with the button and Escape, returning focus", () => {
    render(<MobileNav />);
    const button = screen.getByRole("button", { name: "Open menu" });
    expect(button).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAccessibleName("Close menu");
    expect(screen.getByRole("link", { name: "ID Hunter" })).toBeVisible();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });
});

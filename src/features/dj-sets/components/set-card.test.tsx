import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SetCard } from "@/features/dj-sets/components/set-card";
import type { DjSetSummary } from "@/features/dj-sets/types";

// Obviously synthetic test data — never shown in the UI.
const baseSet: DjSetSummary = {
  slug: "test-artist-test-venue",
  displayTitle: "Test Artist – Test Venue",
  artistNames: ["Test Artist"],
  sources: ["youtube", "soundcloud"],
  trackCount: 12,
  unidentifiedCount: 2,
};

describe("SetCard", () => {
  it("links the title to the set page", () => {
    render(<SetCard set={baseSet} />);
    expect(screen.getByRole("link", { name: "Test Artist – Test Venue" })).toHaveAttribute(
      "href",
      "/sets/test-artist-test-venue",
    );
  });

  it("shows track counts and source platforms", () => {
    render(<SetCard set={baseSet} />);
    expect(screen.getByText("12 tracks, 2 unidentified")).toBeInTheDocument();
    expect(screen.getByText("YouTube, SoundCloud")).toBeInTheDocument();
  });

  it("omits unconfirmed details instead of guessing", () => {
    const { container } = render(<SetCard set={baseSet} />);
    expect(container.querySelector("time")).toBeNull();
    expect(screen.queryByText(/ at /)).not.toBeInTheDocument();
  });

  it("formats confirmed dates", () => {
    render(<SetCard set={{ ...baseSet, performedOn: "2025-07-19", eventLabel: "Test Fest" }} />);
    expect(screen.getByText("19 Jul 2025")).toHaveAttribute("datetime", "2025-07-19");
    expect(screen.getByText(/at Test Fest/)).toBeInTheDocument();
  });
});

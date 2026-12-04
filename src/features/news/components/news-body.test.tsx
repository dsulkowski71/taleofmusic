import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NewsBody } from "@/features/news/components/news-body";

describe("NewsBody", () => {
  it("renders headings, lists, bold, links and a video without raw HTML", () => {
    render(
      <NewsBody
        text={[
          "## Line-up",
          "- **Armin van Buuren**\n- [Tiësto](/artists/tiesto)",
          "Plain <b>text</b> stays text.",
          "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        ].join("\n\n")}
      />,
    );
    expect(screen.getByRole("heading", { name: "Line-up" })).toBeInTheDocument();
    expect(screen.getByText("Armin van Buuren").tagName).toBe("STRONG");
    expect(screen.getByRole("link", { name: "Tiësto" })).toHaveAttribute("href", "/artists/tiesto");
    expect(screen.getByText("Plain <b>text</b> stays text.")).toBeInTheDocument();
    expect(screen.getByTitle("Video")).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  firstPicture,
  NewsBody,
  newsFaq,
  newsHeadings,
  withoutPicture,
} from "@/features/news/components/news-body";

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

describe("pictures in articles", () => {
  it("shows an uploaded picture with its caption", () => {
    render(
      <NewsBody
        text={"Intro\n\n![The main stage](/media/1f0e9d2c-1111-2222-3333-444455556666.jpg)"}
      />,
    );
    expect(screen.getByRole("img", { name: "The main stage" })).toHaveAttribute(
      "src",
      "/media/1f0e9d2c-1111-2222-3333-444455556666.jpg",
    );
  });
});

describe("pasted Markdown", () => {
  const pasted = [
    "\\# 12 Unmissable Events Around the World",
    "Intro text.",
    "## 1. Tomorrowland\n**Dates: July 2027**",
    "| Festival | Country |\n|---|---|\n| Defqon.1 | Netherlands |",
    "> Big quote",
    "1. First\n2. Second",
    "---",
    "## Final Thoughts",
  ].join("\n\n");

  it("leaves out the title line, renders tables, quotes and numbered lists", () => {
    render(<NewsBody text={pasted} />);
    expect(screen.queryByText(/Unmissable Events/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1. Tomorrowland" })).toHaveAttribute(
      "id",
      "1-tomorrowland",
    );
    expect(screen.getByRole("columnheader", { name: "Festival" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Defqon.1" })).toBeInTheDocument();
    expect(screen.getByText("Big quote").closest("blockquote")).not.toBeNull();
    expect(screen.getByText("Second").closest("ol")).not.toBeNull();
    expect(screen.queryByText(/\|/)).not.toBeInTheDocument();
  });

  it("lists the sections for the contents box", () => {
    expect(newsHeadings(pasted).map((h) => h.title)).toEqual(["1. Tomorrowland", "Final Thoughts"]);
  });

  it("takes the first picture out of the text for the top of the page", () => {
    const text = "Intro\n\n![](/media/abc.jpg)\n\nMore";
    const picture = firstPicture(text);
    expect(picture).toEqual({ src: "/media/abc.jpg", alt: "" });
    expect(withoutPicture(text, picture!.src)).not.toContain("/media/abc.jpg");
  });
});

describe("editorial boxes", () => {
  it("makes boxes from label lines, with facts as a list of details", () => {
    render(
      <NewsBody
        text={[
          "Intro.",
          "FESTIVAL QUICK FACTS",
          "- Event: Tomorrowland 2027\n- Location: Boom, Belgium",
          "**FESTIVAL UPDATE**",
          "The dates are confirmed.",
          "> It will be special.\n> — Michiel Beers, Tomorrowland",
        ].join("\n\n")}
      />,
    );
    expect(screen.getByText("FESTIVAL QUICK FACTS").closest("aside")).not.toBeNull();
    expect(screen.getByText("Location").tagName).toBe("DT");
    expect(screen.getByText("The dates are confirmed.").closest("aside")).not.toBeNull();
    expect(screen.getByText(/Michiel Beers/).tagName).toBe("FIGCAPTION");
  });

  it("finds FAQ questions and answers", () => {
    expect(
      newsFaq("## FAQ\n\n### When is Tomorrowland 2027?\n\nIn July.\n\n## Next\n\nText"),
    ).toEqual([{ question: "When is Tomorrowland 2027?", answer: "In July." }]);
  });
});

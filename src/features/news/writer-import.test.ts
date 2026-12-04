import { describe, expect, it } from "vitest";
import { parseWriterOutput } from "@/features/news/writer-import";

describe("parseWriterOutput", () => {
  it("splits the writer's answer into the form fields", () => {
    const result = parseWriterOutput(
      [
        "PART 1 – COMPLETE ARTICLE",
        "# Tomorrowland 2027 Dates Confirmed",
        "**Featured image:** Main stage at night. ALT text: Tomorrowland main stage",
        "Tomorrowland has confirmed its 2027 dates in Boom, Belgium.",
        "## What we know",
        "More text.",
        "PART 2 – SEO PACKAGE",
        "SEO TITLE: Tomorrowland 2027 Dates",
        "META DESCRIPTION:\nTomorrowland returns to Boom in July 2027. Here is what is confirmed.",
        "URL SLUG: /news/tomorrowland-2027-dates",
        "IMAGE SEO: ALT text: Tomorrowland 2027 main stage at night. Caption: The main stage.",
        "PART 3 – SOURCES",
        "1. [Tomorrowland](https://www.tomorrowland.com) – official dates",
        "PART 4 – EDITORIAL NOTES",
        "Line-up not announced yet.",
      ].join("\n\n"),
    );
    expect(result.title).toBe("Tomorrowland 2027 Dates Confirmed");
    expect(result.lead).toBe(
      "Tomorrowland returns to Boom in July 2027. Here is what is confirmed.",
    );
    expect(result.slug).toBe("tomorrowland-2027-dates");
    expect(result.coverAlt).toBe("Tomorrowland 2027 main stage at night.");
    expect(result.body.startsWith("Tomorrowland has confirmed")).toBe(true);
    expect(result.body).not.toContain("Featured image");
    expect(result.body).toContain("## Sources\n\n- [Tomorrowland](https://www.tomorrowland.com)");
    expect(result.notes).toContain("Line-up not announced yet.");
  });

  it("takes plain text as the article", () => {
    const result = parseWriterOutput("# Headline\n\nFirst paragraph here.\n\n## More");
    expect(result.title).toBe("Headline");
    expect(result.lead).toBe("First paragraph here.");
  });
});

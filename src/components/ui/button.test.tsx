import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "@/components/ui/button";

describe("Button", () => {
  it("renders a button with the default variant", () => {
    render(<Button>Play set</Button>);
    const button = screen.getByRole("button", { name: "Play set" });
    expect(button).toBeInTheDocument();
    expect(button).toHaveClass("bg-primary");
  });

  it("renders its child element when asChild is set", () => {
    render(
      <Button asChild>
        <a href="#artists">Artists</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Artists" })).toHaveAttribute("href", "#artists");
  });
});

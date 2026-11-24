import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Omnibox } from "@/features/search/components/omnibox";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const getInput = () => screen.getByRole("textbox", { name: "Search or paste a link" });

describe("Omnibox", () => {
  beforeEach(() => push.mockReset());

  it("searches when free text is submitted", async () => {
    render(<Omnibox />);
    fireEvent.change(getInput(), { target: { value: "warehouse techno" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/search?q=warehouse%20techno"));
  });

  it("switches to adding a set when a supported link is pasted", async () => {
    render(<Omnibox />);
    fireEvent.change(getInput(), { target: { value: "https://soundcloud.com/some-dj/some-set" } });
    expect(screen.getByText(/SoundCloud link — press Enter to add this set/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add this set" }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        `/sets/new?url=${encodeURIComponent("https://soundcloud.com/some-dj/some-set")}`,
      ),
    );
  });

  it("shows an error for unsupported links and does not navigate", async () => {
    render(<Omnibox />);
    fireEvent.change(getInput(), { target: { value: "https://example.com/a/b" } });
    fireEvent.click(screen.getByRole("button", { name: "Add this set" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Only YouTube, SoundCloud and Mixcloud/,
    );
    expect(getInput()).toHaveAttribute("aria-invalid", "true");
    expect(push).not.toHaveBeenCalled();
  });

  it("asks for input when submitted empty", async () => {
    render(<Omnibox />);
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Type an artist/);
  });

  it("links the hint to the input for screen readers", () => {
    render(<Omnibox />);
    const describedBy = getInput().getAttribute("aria-describedby");
    expect(describedBy && document.getElementById(describedBy)).toHaveTextContent(
      /paste a YouTube/,
    );
  });
});

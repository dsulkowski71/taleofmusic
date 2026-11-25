import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Omnibox } from "@/features/search/components/omnibox";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const getInput = () => screen.getByRole("combobox", { name: "Search or paste a link" });

const fetchMock = vi.fn();

describe("Omnibox", () => {
  beforeEach(() => {
    push.mockReset();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(Response.json({ groups: [] }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows debounced suggestions and opens one with the keyboard", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        groups: [
          {
            kind: "artist",
            total: 1,
            hits: [
              {
                kind: "artist",
                href: "/artists/amelie-lens",
                title: "Amélie Lens",
                subtitle: "3 DJ sets",
              },
            ],
          },
        ],
      }),
    );
    render(<Omnibox />);
    const input = getInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "am" } });
    fireEvent.change(input, { target: { value: "amelie" } });
    const option = await screen.findByRole("option", { name: /Amélie Lens/ });
    // Only the last value was sent, after the debounce.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/search?q=amelie");
    expect(input).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveAttribute("aria-activedescendant", option.id);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(push).toHaveBeenCalledWith("/artists/amelie-lens");
  });

  it("does not ask for suggestions for a one-letter query or a link", async () => {
    render(<Omnibox />);
    fireEvent.change(getInput(), { target: { value: "a" } });
    fireEvent.change(getInput(), { target: { value: "https://soundcloud.com/some-dj/some-set" } });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows an error state when suggestions fail", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: "Too many searches. Try again in a moment." }, { status: 429 }),
    );
    render(<Omnibox />);
    fireEvent.focus(getInput());
    fireEvent.change(getInput(), { target: { value: "techno" } });
    expect(
      await screen.findByText("Too many searches. Try again in a moment."),
    ).toBeInTheDocument();
  });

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

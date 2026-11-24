import { render, screen } from "@testing-library/react";
import { Disc3 } from "lucide-react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";

describe("EmptyState", () => {
  it("renders heading, description and next step", () => {
    render(
      <EmptyState
        icon={Disc3}
        title="No DJ sets yet"
        description="Add one."
        action={<a href="/sets/new">Add a DJ set</a>}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "No DJ sets yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a DJ set" })).toBeInTheDocument();
  });

  it("supports a lower heading level", () => {
    render(<EmptyState icon={Disc3} title="Empty" description="x" headingLevel={3} />);
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("is announced as an alert and shows the reference", () => {
    render(<ErrorState title="Didn't load" description="Try again." reference="abc123" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Didn't load");
    expect(screen.getByText("abc123")).toBeInTheDocument();
  });

  it("can be the page title", () => {
    render(<ErrorState asPageTitle title="Didn't load" description="x" />);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});

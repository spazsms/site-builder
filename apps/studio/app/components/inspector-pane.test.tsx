// @vitest-environment jsdom
import type { Section } from "@site-builder/schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspectorPane } from "./inspector-pane";

afterEach(cleanup);

const hero: Section = {
  id: "hero-1",
  type: "content.hero",
  props: { title: "Hello", actions: [] },
};

describe("InspectorPane", () => {
  it("asks for a selection when there is none", () => {
    render(<InspectorPane section={null} onChange={vi.fn()} />);
    expect(screen.getByText(/Select a section/)).toBeTruthy();
  });

  it("names the block and edits its props", () => {
    const onChange = vi.fn();
    render(<InspectorPane section={hero} onChange={onChange} />);
    expect(screen.getByRole("heading", { name: "Hero" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Heading"), { target: { value: "Bye" } });
    expect(onChange).toHaveBeenCalledWith("hero-1", { title: "Bye", actions: [] }, "title");
  });

  it("does not pass on a value the block's schema rejects", () => {
    const onChange = vi.fn();
    render(<InspectorPane section={hero} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Heading"), { target: { value: "x".repeat(121) } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("At most 120 characters")).toBeTruthy();
  });

  it("says so for a type no block is registered for", () => {
    render(
      <InspectorPane section={{ id: "x", type: "form.contact", props: {} }} onChange={vi.fn()} />,
    );
    expect(screen.getByText(/No block is registered for form.contact/)).toBeTruthy();
  });
});

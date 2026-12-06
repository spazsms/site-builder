// @vitest-environment jsdom
import { migrate, type Section } from "@site-builder/schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import demo from "../../../../templates/demo.json";
import { InspectorPane } from "./inspector-pane";

afterEach(cleanup);

// Radix Slider measures its thumb with ResizeObserver, which jsdom lacks.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const doc = migrate(demo);
const page = doc.pages[0]!;
const handlers = () => ({
  onChange: vi.fn(),
  onChangeTheme: vi.fn(),
  onChangeSeo: vi.fn(),
  onShowSite: vi.fn(),
});
const pane = (section: Section | null, on = handlers()) => (
  <InspectorPane section={section} theme={doc.theme} page={page} {...on} />
);

const hero: Section = {
  id: "hero-1",
  type: "content.hero",
  props: { title: "Hello", actions: [] },
};

describe("InspectorPane", () => {
  it("asks for a selection when there is none", () => {
    render(pane(null));
    expect(screen.getByText(/Select a section/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Theme" })).toBeTruthy();
  });

  it("names the block and edits its props", () => {
    const onChange = vi.fn();
    render(pane(hero, { ...handlers(), onChange }));
    expect(screen.getByRole("heading", { name: "Hero" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Heading"), { target: { value: "Bye" } });
    expect(onChange).toHaveBeenCalledWith("hero-1", { title: "Bye", actions: [] }, "title");
  });

  it("does not pass on a value the block's schema rejects", () => {
    const onChange = vi.fn();
    render(pane(hero, { ...handlers(), onChange }));
    fireEvent.change(screen.getByLabelText("Heading"), { target: { value: "x".repeat(121) } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("At most 120 characters")).toBeTruthy();
  });

  it("goes back to the site panel", () => {
    const on = handlers();
    render(pane(hero, on));
    fireEvent.click(screen.getByRole("button", { name: "Site settings" }));
    expect(on.onShowSite).toHaveBeenCalled();
  });

  it("changes the accent colour, and refuses a bad one", () => {
    const on = handlers();
    render(pane(null, on));
    fireEvent.change(screen.getByLabelText("Accent"), { target: { value: "#00aa55" } });
    expect(on.onChangeTheme).toHaveBeenCalledTimes(1);
    const [theme, group] = on.onChangeTheme.mock.calls[0] as [typeof doc.theme, string];
    expect(theme.colors.accent).toBe("#00aa55");
    expect(theme.fonts).toEqual(doc.theme.fonts);
    expect(group).toBe("colors.accent");
    fireEvent.change(screen.getByLabelText("Accent"), { target: { value: "green" } });
    expect(on.onChangeTheme).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Expected a hex colour like #ff4a3d")).toBeTruthy();
  });

  it("edits fonts, radius and motion level", () => {
    const on = handlers();
    render(pane(null, on));
    fireEvent.change(screen.getByLabelText("Headings"), { target: { value: "Fraunces" } });
    fireEvent.click(screen.getByRole("radio", { name: "Off" }));
    fireEvent.keyDown(screen.getByRole("slider", { name: "Corner radius (px)" }), { key: "End" });
    const themes = on.onChangeTheme.mock.calls.map(([t]) => t as typeof doc.theme);
    expect(themes[0]!.fonts.heading).toBe("Fraunces");
    expect(themes[1]!.motion).toBe("off");
    expect(themes[2]!.radius).toBe(64);
  });

  it("edits the page's title and description, and refuses a long title", () => {
    const on = handlers();
    render(pane(null, on));
    fireEvent.change(screen.getByLabelText("Page title"), { target: { value: "Kestrel drone" } });
    expect(on.onChangeSeo).toHaveBeenCalledWith({ ...page.seo, title: "Kestrel drone" }, "title");
    fireEvent.change(screen.getByLabelText("Page title"), { target: { value: "x".repeat(71) } });
    expect(on.onChangeSeo).toHaveBeenCalledTimes(1);
    expect(screen.getByText("At most 70 characters")).toBeTruthy();
  });

  it("says so for a type no block is registered for", () => {
    render(pane({ id: "x", type: "form.contact", props: {} }));
    expect(screen.getByText(/No block is registered for form.contact/)).toBeTruthy();
  });
});

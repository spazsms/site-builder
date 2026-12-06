// @vitest-environment jsdom
import { createMemoryProvider } from "@site-builder/sdk";
import { createQueryClient, SiteDataRoot } from "@site-builder/sdk/react";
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
  onChangeSiteName: vi.fn(),
  onChangeTheme: vi.fn(),
  onChangeSeo: vi.fn(),
  onShowSite: vi.fn(),
  onSelectViewpoint: vi.fn(),
  onChangeViewpoint: vi.fn(),
  onMoveViewpoint: vi.fn(),
  onDeleteViewpoint: vi.fn(),
  onRecapture: vi.fn(() => Promise.resolve<string | null>(null)),
  onAddEntry: vi.fn(),
});
// The model picker inside a scene block's form needs the data provider.
const provider = createMemoryProvider([demo]);
const client = createQueryClient();
const OWNER = { canEdit: true, canChangeSite: true };
const pane = (
  section: Section | null,
  on = handlers(),
  viewpoint: number | null = null,
  access = OWNER,
) => (
  <SiteDataRoot provider={provider} client={client}>
    <InspectorPane
      section={section}
      siteName={doc.site.name}
      theme={doc.theme}
      page={page}
      viewpoint={viewpoint}
      {...access}
      {...on}
    />
  </SiteDataRoot>
);

const station = (label: string, az: number) => ({
  az,
  polar: 90,
  radius: 8,
  target: [0, 0, 0],
  side: "left",
  label,
});
const orbit: Section = {
  id: "orbit-1",
  type: "scene.orbit",
  props: { stations: [station("Intro", 0), station("Camera", 12), station("Rotors", 70)] },
};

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

  it("edits the site name and refuses an empty one", () => {
    const on = handlers();
    render(pane(null, on));
    fireEvent.change(screen.getByLabelText("Site name"), { target: { value: "Falcon" } });
    expect(on.onChangeSiteName).toHaveBeenCalledWith("Falcon");
    fireEvent.change(screen.getByLabelText("Site name"), { target: { value: "" } });
    expect(on.onChangeSiteName).toHaveBeenCalledTimes(1);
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

  describe("viewpoint card", () => {
    it("shows the selected viewpoint, not the whole list, and edits only it", () => {
      const on = handlers();
      render(pane(orbit, on, 1));
      expect(screen.getByRole("heading", { name: "Viewpoint 2 · Camera" })).toBeTruthy();
      expect(screen.queryByDisplayValue("Rotors")).toBeNull();
      fireEvent.change(screen.getByLabelText("Heading"), { target: { value: "A camera" } });
      expect(on.onChangeViewpoint).toHaveBeenCalledWith(
        1,
        { ...station("Camera", 12), heading: "A camera" },
        "heading",
      );
    });

    it("starts on the first viewpoint when none is selected, and clamps a stale index", () => {
      render(pane(orbit, handlers(), null));
      expect(screen.getByRole("heading", { name: "Viewpoint 1 · Intro" })).toBeTruthy();
      cleanup();
      render(pane(orbit, handlers(), 9));
      expect(screen.getByRole("heading", { name: "Viewpoint 3 · Rotors" })).toBeTruthy();
    });

    it("steps to the previous and next viewpoint, and stops at the ends", () => {
      const on = handlers();
      const { rerender } = render(pane(orbit, on, 1));
      fireEvent.click(screen.getByRole("button", { name: "Previous viewpoint" }));
      fireEvent.click(screen.getByRole("button", { name: "Next viewpoint" }));
      expect(on.onSelectViewpoint.mock.calls).toEqual([[0], [2]]);
      rerender(pane(orbit, on, 0));
      expect(screen.getByRole("button", { name: "Previous viewpoint" })).toHaveProperty(
        "disabled",
        true,
      );
    });

    it("recaptures, moves and deletes the shown viewpoint", () => {
      const on = handlers();
      render(pane(orbit, on, 1));
      fireEvent.click(screen.getByRole("button", { name: "Recapture from preview" }));
      fireEvent.click(screen.getByRole("button", { name: "Move viewpoint later" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete viewpoint" }));
      expect(on.onRecapture).toHaveBeenCalledWith(1);
      expect(on.onMoveViewpoint).toHaveBeenCalledWith(1, 2);
      expect(on.onDeleteViewpoint).toHaveBeenCalledWith(1);
    });

    it("says so when the preview does not answer a recapture", async () => {
      const on = {
        ...handlers(),
        onRecapture: vi.fn(() => Promise.resolve<string | null>("The preview did not answer.")),
      };
      render(pane(orbit, on, 0));
      fireEvent.click(screen.getByRole("button", { name: "Recapture from preview" }));
      expect((await screen.findByRole("alert")).textContent).toContain("did not answer");
    });

    it("explains how to add the first viewpoint", () => {
      render(pane({ ...orbit, props: { stations: [] } }));
      expect(screen.getByText(/No viewpoints yet/)).toBeTruthy();
    });
  });

  describe("journey and reveal cards", () => {
    const journey: Section = {
      id: "journey-1",
      type: "scene.journey",
      props: {
        route: [
          [0, 0, 0],
          [0, 0, -10],
        ],
        milestones: [
          { at: 0, side: "left", label: "Take off" },
          { at: 0.5, side: "right", label: "Landing" },
        ],
      },
    };
    const reveal: Section = {
      id: "reveal-1",
      type: "scene.reveal",
      props: {
        sections: [
          { heading: "Built light", align: "center", tone: "default", turn: 0 },
          { heading: "Sees clear", align: "right", tone: "accent", turn: 140 },
        ],
      },
    };

    it("shows a journey milestone with its position on the route and the route list", () => {
      const on = handlers();
      render(pane(journey, on, 1));
      expect(screen.getByRole("heading", { name: "Milestone 2 · Landing" })).toBeTruthy();
      expect(screen.getByRole("slider", { name: "Position on route" })).toBeTruthy();
      // The route stays a list of points in the form.
      expect(screen.getByText("Route")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Use the object's position now" }));
      expect(on.onRecapture).toHaveBeenCalledWith(1);
    });

    it("edits a reveal section with a turn slider, has no capture, and adds sections by hand", () => {
      const on = handlers();
      render(pane(reveal, on, 1));
      expect(screen.getByRole("heading", { name: "Section 2 · Sees clear" })).toBeTruthy();
      expect(screen.getByRole("slider", { name: "Turn (°)" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Recapture|position now/ })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Add section" }));
      expect(on.onAddEntry).toHaveBeenCalledTimes(1);
    });
  });

  describe("roles", () => {
    const EDITOR = { canEdit: true, canChangeSite: false };
    const VIEWER = { canEdit: false, canChangeSite: false };

    it("lets an editor change a section but not the theme or SEO", () => {
      const on = handlers();
      const { unmount } = render(pane(hero, on, null, EDITOR));
      fireEvent.change(screen.getByLabelText("Heading"), { target: { value: "Bye" } });
      expect(on.onChange).toHaveBeenCalledTimes(1);
      unmount();
      render(pane(null, on, null, EDITOR));
      const field = screen.getByLabelText("Page title");
      expect(field.matches(":disabled")).toBe(true);
      fireEvent.change(field, { target: { value: "New" } });
      expect(on.onChangeSeo).not.toHaveBeenCalled();
      expect(on.onChangeTheme).not.toHaveBeenCalled();
    });

    it("shows a viewer the values with nothing to change", () => {
      const on = handlers();
      const { unmount } = render(pane(hero, on, null, VIEWER));
      const heading = screen.getByLabelText<HTMLInputElement>("Heading");
      expect(heading.value).toBe("Hello");
      expect(heading.matches(":disabled")).toBe(true);
      fireEvent.change(heading, { target: { value: "Bye" } });
      unmount();
      render(pane(orbit, on, 1, VIEWER));
      for (const name of ["Move viewpoint earlier", "Move viewpoint later", "Delete viewpoint"]) {
        expect(screen.getByRole("button", { name }).matches(":disabled")).toBe(true);
      }
      expect(
        screen.getByRole("button", { name: "Recapture from preview" }).matches(":disabled"),
      ).toBe(true);
      expect(on.onChange).not.toHaveBeenCalled();
      expect(on.onChangeViewpoint).not.toHaveBeenCalled();
    });
  });
});

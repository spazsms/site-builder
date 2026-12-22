import { canvasSite } from "../../../../packages/schema/testing/canvas";
import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorSession } from "../lib/use-editor-session";
import CanvasEditor from "./canvas-editor";

// The dialogs read the backend; this test is about the board and its tools.
vi.mock("../components/session-dialogs", () => ({ SessionDialogs: () => null }));
// Dropping a file uploads it; these tests do not.
vi.mock("@site-builder/sdk/react", () => ({
  useUploadAsset: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("../lib/data", () => ({
  provider: {},
  queryClient: {},
  auth: null,
  SITE_ID: "site_blank",
}));

const doc = canvasSite();
const page = doc.pages[0]!;
const frame = page.canvas!;

const session = (canEdit: boolean): EditorSession =>
  ({
    siteId: "site_blank",
    doc,
    page,
    me: null,
    role: canEdit ? "editor" : "viewer",
    canEdit,
    canStructure: canEdit,
    autosave: {},
    saveStatus: "saved",
    undo: () => {},
    redo: () => {},
    canUndo: false,
    canRedo: false,
    dialog: null,
    openDialog: () => {},
    closeDialog: () => {},
    publishedDoc: null,
    setPublishedDoc: () => {},
    onSignOut: undefined,
  }) as unknown as EditorSession;

const show = (canEdit: boolean) =>
  render(
    <TooltipProvider>
      <CanvasEditor session={session(canEdit)} doc={doc} page={page} frame={frame} />
    </TooltipProvider>,
  );

beforeEach(() => {
  // The workspace is measured to fit the page: 1440 px wide, as in the design.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private callback: () => void) {}
      observe() {
        this.callback();
      }
      disconnect() {}
    },
  );
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, value: 1440 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, value: 900 });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.className = "";
});

describe("the canvas editor shell", () => {
  it("fits the page at 80% and zooms with the buttons and with Ctrl and the wheel", () => {
    show(true);
    expect(screen.getByRole("button", { name: "Fit the page, now at 80%" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByRole("button", { name: "Fit the page, now at 90%" })).toBeTruthy();
    fireEvent.wheel(screen.getByRole("main", { name: "Workspace" }), {
      deltaY: -300,
      ctrlKey: true,
    });
    const zoomed = screen.getByRole("group", { name: "Zoom" });
    expect(
      within(zoomed).getByRole("button", { name: /^Fit the page, now at (1\d\d)%$/ }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Fit the page/ }));
    expect(screen.getByRole("button", { name: "Fit the page, now at 80%" })).toBeTruthy();
  });

  it("stops zooming out at 25%", () => {
    show(true);
    for (let i = 0; i < 12; i++) fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(screen.getByRole("button", { name: "Fit the page, now at 25%" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Zoom out" }).hasAttribute("disabled")).toBe(true);
  });

  it("gives an editor the shape tools", () => {
    show(true);
    const tools = screen.getByRole("toolbar", { name: "Tools" });
    for (const name of ["Select", "Pan", "Rectangle", "Sphere", "Free form"]) {
      expect(within(tools).getByRole("button", { name })).toBeTruthy();
    }
    fireEvent.click(within(tools).getByRole("button", { name: "Rectangle" }), { detail: 1 });
    expect(
      within(tools).getByRole("button", { name: "Rectangle" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("lets a viewer pan and zoom but shows no drawing tools", () => {
    show(false);
    const tools = screen.getByRole("toolbar", { name: "Tools" });
    expect(within(tools).getByRole("button", { name: "Select" })).toBeTruthy();
    expect(within(tools).getByRole("button", { name: "Pan" })).toBeTruthy();
    for (const name of ["Rectangle", "Sphere", "Free form"]) {
      expect(within(tools).queryByRole("button", { name })).toBeNull();
    }
    fireEvent.click(within(tools).getByRole("button", { name: "Pan" }), { detail: 1 });
    expect(within(tools).getByRole("button", { name: "Pan" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(screen.getByRole("button", { name: "Fit the page, now at 70%" })).toBeTruthy();
    expect(screen.queryByText("Pick a shape, then drag on the grid")).toBeNull();
  });

  it("remembers the studio's light or dark colours in this browser", () => {
    window.localStorage.removeItem("studio-theme");
    const first = show(true);
    expect(document.documentElement.classList.contains("cv-studio")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Use dark studio" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("studio-theme")).toBe("dark");
    first.unmount();
    // Closing the canvas editor gives the section editor its own colours back.
    expect(document.documentElement.classList.contains("cv-studio")).toBe(false);
    show(true);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(screen.getByRole("button", { name: "Use light studio" })).toBeTruthy();
    window.localStorage.removeItem("studio-theme");
  });

  it("lists the pages and what is on this one", () => {
    show(true);
    const nav = screen.getByRole("navigation", { name: "Pages and shapes" });
    expect(within(nav).getByRole("button", { name: /Home/ }).getAttribute("aria-current")).toBe(
      "page",
    );
    for (const shape of frame.shapes)
      expect(within(nav).getByText(shape.name || shape.type)).toBeTruthy();
  });
});

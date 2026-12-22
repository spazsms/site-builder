import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canvasSite, shape } from "../../../../packages/schema/testing/canvas";
import { ConflictDialog } from "../components/conflict-dialog";
import { useEditor } from "../lib/editor-store";
import type { EditorSession } from "../lib/use-editor-session";
import CanvasEditor from "./canvas-editor";

// Only the conflict dialog of the shared dialogs: that is what a drag has to coexist with.
vi.mock("../components/session-dialogs", () => ({
  SessionDialogs: ({ session }: { session: EditorSession }) => (
    <ConflictDialog
      open={session.autosave.status === "conflict"}
      busy={false}
      failed={false}
      onReload={() => {}}
      onKeepMine={() => {}}
    />
  ),
}));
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

const store = () => useEditor.getState();
const shapes = () => store().doc!.pages[0]!.canvas!.shapes;
const past = () => useEditor.temporal.getState().pastStates.length;
const box = (id: string) => shapes().find((s) => s.id === id)!;

// The page is fitted at 80% on the 1440 px workspace: page (x, y) is on screen at (456 + 0.8x, 112 + 0.8y).
const screenAt = (x: number, y: number) => ({ clientX: 456 + 0.8 * x, clientY: 112 + 0.8 * y });
// Found once: an open dialog hides the page from the accessibility tree.
let workspace: HTMLElement;
const ground = () => workspace;
const pointer = (type: "pointerDown" | "pointerMove" | "pointerUp", x: number, y: number) =>
  fireEvent[type](ground(), { ...screenAt(x, y), button: 0, pointerId: 1 });

let status = "saved";
function Harness({ canEdit = true }: { canEdit?: boolean }) {
  const doc = useEditor((s) => s.doc)!;
  const page = doc.pages[0]!;
  const session = {
    siteId: "site_blank",
    doc,
    page,
    me: null,
    role: canEdit ? "editor" : "viewer",
    canEdit,
    canStructure: canEdit,
    autosave: { status },
    saveStatus: status,
    undo: store().undo,
    redo: store().redo,
    canUndo: false,
    canRedo: false,
    dialog: null,
    openDialog: () => {},
    closeDialog: () => {},
    publishedDoc: null,
    setPublishedDoc: () => {},
    onSignOut: undefined,
  } as unknown as EditorSession;
  return (
    <TooltipProvider>
      <CanvasEditor session={session} doc={doc} page={page} />
    </TooltipProvider>
  );
}

const open = (canEdit = true) => {
  const doc = canvasSite();
  doc.pages[0]!.canvas!.shapes = [
    shape("a", [], { name: "Alpha", x: 96, y: 96, w: 360, h: 216 }),
    shape("b", [], { name: "Beta", x: 528, y: 96, w: 240, h: 240, type: "sphere" }),
  ];
  store().setRole(canEdit ? "editor" : "viewer");
  store().open(doc);
  const view = render(<Harness canEdit={canEdit} />);
  workspace = screen.getByRole("main", { name: "Workspace" });
  return view;
};

beforeEach(() => {
  status = "saved";
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private callback: (entries: unknown[]) => void) {}
      observe() {
        this.callback([]);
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

describe("drawing", () => {
  it("places 360×216 for a 40 px drag with the Rectangle tool, selects it and goes back to Select", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Rectangle" }), { detail: 1 });
    pointer("pointerDown", 480, 600);
    pointer("pointerMove", 520, 600);
    pointer("pointerUp", 520, 600);
    expect(shapes()).toHaveLength(3);
    expect(box(store().selection.shapeId!)).toMatchObject({
      type: "rect",
      name: "Rectangle",
      x: 480,
      y: 600,
      w: 360,
      h: 216,
      pinned: true,
    });
    expect(screen.getByRole("button", { name: "Select" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(past()).toBe(1);
  });

  it("draws the size that was dragged, on the grid", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Sphere" }), { detail: 1 });
    pointer("pointerDown", 100, 500);
    pointer("pointerMove", 400, 650);
    pointer("pointerUp", 400, 650);
    expect(box(store().selection.shapeId!)).toMatchObject({ type: "sphere", w: 312, h: 312 });
  });

  it("lists a shape drawn off the page as a draft", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Rectangle" }), { detail: 1 });
    pointer("pointerDown", 1100, 200);
    pointer("pointerUp", 1100, 200);
    const nav = screen.getByRole("navigation", { name: "Pages and shapes" });
    const row = within(nav)
      .getByRole("button", { name: /Rectangle/, pressed: true })
      .closest("li")!;
    expect(within(row).getByText("Draft")).toBeTruthy();
  });

  it("draws a free form from a stroke", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Free form" }), { detail: 1 });
    pointer("pointerDown", 300, 500);
    for (let i = 1; i <= 24; i++) {
      const t = (i / 24) * Math.PI * 2;
      pointer("pointerMove", 300 + Math.sin(t) * 150, 500 + 100 - Math.cos(t) * 100);
    }
    pointer("pointerUp", 300, 500);
    const drawn = box(store().selection.shapeId!);
    expect(drawn.type).toBe("free");
    expect(drawn.points.length).toBeGreaterThanOrEqual(3);
  });

  it("does not let a viewer draw", () => {
    open(false);
    expect(screen.queryByRole("button", { name: "Rectangle" })).toBeNull();
    pointer("pointerDown", 480, 600);
    pointer("pointerUp", 480, 600);
    expect(shapes()).toHaveLength(2);
  });
});

describe("moving", () => {
  it("keeps a drag out of the document until release, and is one undo step", () => {
    open();
    const before = box("a");
    pointer("pointerDown", 200, 200);
    expect(store().selection.shapeId).toBe("a");
    pointer("pointerMove", 250, 230);
    pointer("pointerMove", 320, 260);
    expect(box("a")).toBe(before);
    expect(past()).toBe(0);
    pointer("pointerUp", 320, 260);
    // 120 px right and 60 px down from (96, 96) is (216, 156): on the 24 px grid, (216, 168).
    expect(box("a")).toMatchObject({ x: 216, y: 168 });
    expect(past()).toBe(1);
    act(() => store().undo());
    expect(box("a")).toMatchObject({ x: 96, y: 96 });
  });

  it("does not change a shape that was only clicked", () => {
    open();
    pointer("pointerDown", 200, 200);
    pointer("pointerUp", 200, 200);
    expect(store().selection.shapeId).toBe("a");
    expect(past()).toBe(0);
  });

  it("lets go of the selection on a click on the empty page", () => {
    open();
    pointer("pointerDown", 200, 200);
    pointer("pointerUp", 200, 200);
    pointer("pointerDown", 900, 900);
    pointer("pointerUp", 900, 900);
    expect(store().selection.shapeId).toBeNull();
  });

  it("drops a drag on Escape, as it was before", () => {
    open();
    pointer("pointerDown", 200, 200);
    pointer("pointerMove", 400, 400);
    fireEvent.keyDown(window, { key: "Escape" });
    pointer("pointerUp", 400, 400);
    expect(box("a")).toMatchObject({ x: 96, y: 96 });
    expect(past()).toBe(0);
  });

  it("keeps the local version when a conflict opens during a drag", () => {
    const view = open();
    pointer("pointerDown", 200, 200);
    pointer("pointerMove", 300, 200);
    status = "conflict";
    view.rerender(<Harness />);
    expect(screen.getByRole("dialog")).toBeTruthy();
    pointer("pointerMove", 320, 200);
    pointer("pointerUp", 320, 200);
    // The drag was kept: the dialog offers to keep it or to take the server's copy.
    expect(box("a")).toMatchObject({ x: 216 });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("does not let a viewer move a shape, but lets them select it", () => {
    open(false);
    pointer("pointerDown", 200, 200);
    pointer("pointerMove", 400, 400);
    pointer("pointerUp", 400, 400);
    expect(store().selection.shapeId).toBe("a");
    expect(box("a")).toMatchObject({ x: 96, y: 96 });
    expect(screen.queryByRole("toolbar", { name: /shape tools/ })).toBeNull();
  });
});

describe("resizing", () => {
  it("drags a corner, with the opposite corner staying, as one undo step", () => {
    open();
    pointer("pointerDown", 200, 200);
    pointer("pointerUp", 200, 200);
    const handle = document.querySelector('[data-handle="se"]')!;
    fireEvent.pointerDown(handle, { ...screenAt(456, 312), button: 0, pointerId: 1 });
    pointer("pointerMove", 576, 360);
    pointer("pointerUp", 576, 360);
    expect(box("a")).toMatchObject({ x: 96, y: 96, w: 480, h: 264 });
    expect(past()).toBe(1);
  });

  it("stops at 96 px", () => {
    open();
    pointer("pointerDown", 200, 200);
    pointer("pointerUp", 200, 200);
    const handle = document.querySelector('[data-handle="se"]')!;
    fireEvent.pointerDown(handle, { ...screenAt(456, 312), button: 0, pointerId: 1 });
    pointer("pointerMove", 100, 100);
    pointer("pointerUp", 100, 100);
    expect(box("a")).toMatchObject({ w: 96, h: 96 });
  });
});

describe("the shape bar", () => {
  it("pins or floats, snaps and deletes the selected shape", () => {
    open();
    pointer("pointerDown", 200, 200);
    pointer("pointerUp", 200, 200);
    const bar = screen.getByRole("toolbar", { name: "Alpha, shape tools" });
    fireEvent.click(within(bar).getByRole("button", { name: /Pinned/ }));
    expect(box("a").pinned).toBe(false);
    fireEvent.click(within(bar).getByRole("button", { name: /Floating/ }));
    expect(box("a").pinned).toBe(true);
    expect(within(bar).getByRole("button", { name: /Snap/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(within(bar).getByRole("button", { name: /Snap/ }));
    expect(within(bar).getByRole("button", { name: /Snap/ }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    fireEvent.click(within(bar).getByRole("button", { name: /Delete/ }));
    expect(shapes().map((s) => s.id)).toEqual(["b"]);
    expect(store().selection.shapeId).toBeNull();
  });

  it("moves by 1 px with snap off", () => {
    open();
    pointer("pointerDown", 200, 200);
    pointer("pointerUp", 200, 200);
    fireEvent.click(screen.getByRole("button", { name: /Snap/ }));
    pointer("pointerDown", 200, 200);
    pointer("pointerMove", 237, 213);
    pointer("pointerUp", 237, 213);
    expect(box("a")).toMatchObject({ x: 133, y: 109 });
  });
});

describe("the keyboard alone", () => {
  const press = (key: string, shift = false) => fireEvent.keyDown(window, { key, shiftKey: shift });

  it("places a shape of the default size in the middle of the view with Enter on its tool", () => {
    open();
    // A click with no pointer (detail 0) is Enter or Space on the button.
    fireEvent.click(screen.getByRole("button", { name: "Rectangle" }));
    const added = box(store().selection.shapeId!);
    expect(added).toMatchObject({ type: "rect", w: 360, h: 216, x: 144, y: 312 });
    expect(screen.getByRole("button", { name: "Select" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("selects from the list, moves, resizes, deletes and lets go", () => {
    open();
    const nav = screen.getByRole("navigation", { name: "Pages and shapes" });
    fireEvent.click(within(nav).getByRole("button", { name: "Alpha" }));
    expect(store().selection.shapeId).toBe("a");
    press("ArrowRight");
    press("ArrowRight");
    press("ArrowDown");
    expect(box("a")).toMatchObject({ x: 144, y: 120 });
    // One burst of keys is one undo step.
    expect(past()).toBe(1);
    press("ArrowRight", true);
    press("ArrowDown", true);
    expect(box("a")).toMatchObject({ x: 144, y: 120, w: 384, h: 240 });
    press("Delete");
    expect(shapes().map((s) => s.id)).toEqual(["b"]);
    fireEvent.click(within(nav).getByRole("button", { name: "Beta" }));
    press("Escape");
    expect(store().selection.shapeId).toBeNull();
  });

  it("leaves the arrow keys to a field that has focus", () => {
    open();
    const nav = screen.getByRole("navigation", { name: "Pages and shapes" });
    fireEvent.click(within(nav).getByRole("button", { name: "Alpha" }));
    fireEvent.click(screen.getByRole("button", { name: "Mote, site menu" }));
    fireEvent.keyDown(screen.getByLabelText("Site name"), { key: "ArrowRight" });
    expect(box("a")).toMatchObject({ x: 96 });
  });

  it("reorders the list, which is the paint order", () => {
    open();
    act(() =>
      store().edit((doc) => {
        const list = doc.pages[0]!.canvas!.shapes;
        list.push(list.shift()!);
      }),
    );
    expect(shapes().map((s) => s.id)).toEqual(["b", "a"]);
  });
});

describe("size templates", () => {
  const armed = (name: string) => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Rectangle" }), { detail: 1 });
    const strip = screen.getByRole("group", { name: "Size template, optional" });
    fireEvent.click(within(strip).getByRole("button", { name: new RegExp(name) }), { detail: 1 });
    return strip;
  };

  it("offers the sizes that fit the page under the shape tools, and Any size", () => {
    open();
    expect(screen.queryByRole("group", { name: "Size template, optional" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Rectangle" }), { detail: 1 });
    const strip = screen.getByRole("group", { name: "Size template, optional" });
    const names = within(strip)
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(names).toEqual([
      "Any sizeDraw it as big as you like",
      "Hero912 by 384",
      "Banner912 by 144",
      "Half432 by 288",
      "Card288 by 360",
      "Square288 by 288",
      "Video768 by 432",
      "Portrait216 by 384",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Sphere" }), { detail: 1 });
    expect(
      within(screen.getByRole("group", { name: "Size template, optional" })).getByRole("button", {
        name: /Extra large/,
      }),
    ).toBeTruthy();
    // The free form has no template.
    fireEvent.click(screen.getByRole("button", { name: "Free form" }), { detail: 1 });
    expect(screen.queryByRole("group", { name: "Size template, optional" })).toBeNull();
  });

  it("shows the size as an outline that follows the pointer, and a click places it centred there", () => {
    armed("Square");
    pointer("pointerMove", 480, 600);
    // Once on the Square chip, once on the outline's label.
    expect(screen.getAllByText("288 by 288")).toHaveLength(2);
    pointer("pointerDown", 480, 600);
    pointer("pointerUp", 480, 600);
    expect(box(store().selection.shapeId!)).toMatchObject({
      type: "rect",
      x: 336,
      y: 456,
      w: 288,
      h: 288,
    });
    expect(past()).toBe(1);
    // Placed: the tool and the choice are gone.
    expect(screen.getByRole("button", { name: "Select" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.queryByRole("group", { name: "Size template, optional" })).toBeNull();
  });

  it("keeps a template that is placed near an edge inside the 24 px margins", () => {
    armed("Square");
    pointer("pointerDown", 900, 100);
    pointer("pointerUp", 900, 100);
    expect(box(store().selection.shapeId!)).toMatchObject({ x: 648, y: 24, w: 288, h: 288 });
  });

  it("draws the dragged box when the drag is long, and ignores the template", () => {
    armed("Square");
    pointer("pointerDown", 120, 500);
    pointer("pointerMove", 480, 700);
    pointer("pointerUp", 480, 700);
    expect(box(store().selection.shapeId!)).toMatchObject({ x: 120, y: 504, w: 360, h: 192 });
  });

  it("is placed in the middle of the view when the chip is pressed by keyboard", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Rectangle" }), { detail: 1 });
    const strip = screen.getByRole("group", { name: "Size template, optional" });
    fireEvent.click(within(strip).getByRole("button", { name: /Hero/ }), { detail: 0 });
    expect(box(store().selection.shapeId!)).toMatchObject({ x: 24, y: 240, w: 912, h: 384 });
    expect(past()).toBe(1);
  });

  it("changes the size of the selected shape from its bar, as one undo step", () => {
    open();
    fireEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: "Alpha" }));
    const bar = screen.getByRole("toolbar", { name: "Alpha, shape tools" });
    fireEvent.click(within(bar).getByRole("button", { name: "Size" }));
    expect(screen.getByText("Now 360 by 216")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Banner/ }));
    expect(box("a")).toMatchObject({ x: 24, y: 96, w: 912, h: 144 });
    expect(past()).toBe(1);
    store().undo();
    expect(box("a")).toMatchObject({ x: 96, w: 360, h: 216 });
  });
});

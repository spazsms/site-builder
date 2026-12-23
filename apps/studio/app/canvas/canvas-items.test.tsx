import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canvasSite, imageItem, shape } from "../../../../packages/schema/testing/canvas";
import { useEditor } from "../lib/editor-store";
import type { EditorSession } from "../lib/use-editor-session";
import CanvasEditor from "./canvas-editor";

const upload = vi.hoisted(() => vi.fn());
vi.mock("../components/session-dialogs", () => ({ SessionDialogs: () => null }));
vi.mock("@site-builder/sdk/react", () => ({
  useUploadAsset: () => ({ mutateAsync: upload, isPending: false }),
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
const holder = (id: string) => shapes().find((s) => s.id === id)!;

// The page is fitted at 80% on the 1440 px workspace: page (x, y) is on screen at (456 + 0.8x, 112 + 0.8y).
const screenAt = (x: number, y: number) => ({ clientX: 456 + 0.8 * x, clientY: 112 + 0.8 * y });
let workspace: HTMLElement;
const pointer = (type: "pointerDown" | "pointerMove" | "pointerUp", x: number, y: number) =>
  fireEvent[type](workspace, { ...screenAt(x, y), button: 0, pointerId: 1 });
const drag = (from: [number, number], to: [number, number]) => {
  pointer("pointerDown", ...from);
  pointer("pointerMove", ...to);
  pointer("pointerUp", ...to);
};

function Harness({ canEdit }: { canEdit: boolean }) {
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
    autosave: { status: "saved" },
    saveStatus: "saved",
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

/** Alpha (96, 96, 360×216) holds a picture at page (120, 120, 120×80); Beta is a sphere next to it. */
const open = (canEdit = true) => {
  const doc = canvasSite();
  const picture = { ...imageItem("pic", null), x: 24, y: 24, w: 120, h: 80 };
  doc.pages[0]!.canvas!.shapes = [
    shape("a", [picture], { name: "Alpha", x: 96, y: 96, w: 360, h: 216 }),
    shape("b", [], { name: "Beta", x: 528, y: 96, w: 240, h: 240, type: "sphere" }),
  ];
  store().setRole(canEdit ? "editor" : "viewer");
  store().open(doc);
  render(<Harness canEdit={canEdit} />);
  workspace = screen.getByRole("main", { name: "Workspace" });
};

/** Selects Alpha, then its picture. */
const pickPicture = () => {
  pointer("pointerDown", 300, 280);
  pointer("pointerUp", 300, 280);
  pointer("pointerDown", 180, 160);
  pointer("pointerUp", 180, 160);
};

beforeEach(() => {
  upload.mockReset();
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

describe("picking an item", () => {
  it("selects the shape first, then an item of it, and shows the item's own bar", () => {
    open();
    pointer("pointerDown", 180, 160);
    pointer("pointerUp", 180, 160);
    expect(store().selection).toMatchObject({ shapeId: "a", itemId: null });
    pointer("pointerDown", 180, 160);
    pointer("pointerUp", 180, 160);
    expect(store().selection).toMatchObject({ shapeId: "a", itemId: "pic" });
    expect(screen.getByRole("toolbar", { name: "Image, item tools" })).toBeTruthy();
    expect(screen.queryByRole("toolbar", { name: "Alpha, shape tools" })).toBeNull();
  });

  it("goes back to the shape on Escape, then to nothing", () => {
    open();
    pickPicture();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(store().selection).toMatchObject({ shapeId: "a", itemId: null });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(store().selection.shapeId).toBeNull();
  });
});

describe("adding an item", () => {
  it("puts it in the selected shape from the shape's bar, and selects it", () => {
    open();
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    const bar = screen.getByRole("toolbar", { name: "Alpha, shape tools" });
    fireEvent.click(within(bar).getByRole("button", { name: "Button" }));
    expect(holder("a").items).toHaveLength(2);
    expect(holder("a").items[1]).toMatchObject({ type: "button", label: "Button" });
    expect(store().selection.itemId).toBe(holder("a").items[1]!.id);
    expect(past()).toBe(1);
  });

  it("puts it on the page as a loose shape from the Add tool when nothing is selected", () => {
    open();
    fireEvent.keyDown(screen.getByRole("button", { name: "Add" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Image" }));
    expect(shapes()).toHaveLength(3);
    const loose = shapes()[2]!;
    expect(loose).toMatchObject({ type: "loose", pinned: true });
    expect(loose.items).toHaveLength(1);
    expect(store().selection).toMatchObject({ shapeId: loose.id, itemId: loose.items[0]!.id });
    expect(past()).toBe(1);
  });

  it("gives a viewer neither the Add tool nor the item buttons", () => {
    open(false);
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull();
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    expect(screen.queryByRole("toolbar", { name: "Alpha, shape tools" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Delete / })).toBeNull();
  });
});

describe("moving an item", () => {
  it("moves it inside its shape as one undo step", () => {
    open();
    pickPicture();
    drag([180, 160], [252, 184]);
    expect(holder("a").items[0]).toMatchObject({ x: 96, y: 48 });
    expect(past()).toBe(1);
    act(() => store().undo());
    expect(holder("a").items[0]).toMatchObject({ x: 24, y: 24 });
  });

  it("moves its outline with it, leaving nothing behind where it started", () => {
    open();
    pointer("pointerDown", 130, 130);
    pointer("pointerUp", 130, 130);
    const outline = () =>
      document.querySelector<HTMLElement>('[data-item-outline="pic"] > div')?.style.left;
    const start = outline();
    pointer("pointerDown", 130, 130);
    pointer("pointerMove", 154, 130);
    expect(parseFloat(outline()!)).toBeCloseTo(parseFloat(start!) + 24 * 0.8);
    // Carried out of its shape, the dashed box is its only outline.
    pointer("pointerMove", 700, 700);
    expect(outline()).toBeUndefined();
    pointer("pointerUp", 700, 700);
  });

  it("stops at the shape's edge while the pointer is still in the shape", () => {
    open();
    pickPicture();
    // The picture is grabbed at its left part and pulled to the far right of the shape.
    drag([130, 160], [450, 300]);
    const item = holder("a").items[0]!;
    expect(item.x + item.w).toBeLessThanOrEqual(360);
    expect(item.y + item.h).toBeLessThanOrEqual(216);
    expect(holder("a").items).toHaveLength(1);
  });

  it("moves it to another shape when it is let go over that shape, as one undo step", () => {
    open();
    pickPicture();
    drag([180, 160], [648, 216]);
    expect(holder("a").items).toHaveLength(0);
    expect(holder("b").items).toHaveLength(1);
    expect(holder("b").items[0]!.id).toBe("pic");
    expect(store().selection).toMatchObject({ shapeId: "b", itemId: "pic" });
    expect(past()).toBe(1);
    act(() => store().undo());
    expect(holder("a").items.map((item) => item.id)).toEqual(["pic"]);
    expect(holder("b").items).toHaveLength(0);
  });

  it("shows where it will land while it is carried, and puts it back on Escape", () => {
    open();
    pickPicture();
    pointer("pointerDown", 180, 160);
    pointer("pointerMove", 648, 216);
    expect(screen.getByText("Drop in Beta")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByText("Drop in Beta")).toBeNull();
    pointer("pointerUp", 648, 216);
    expect(holder("a").items).toHaveLength(1);
    expect(past()).toBe(0);
  });

  it("makes a loose shape of it when it is let go on the page, as one undo step", () => {
    open();
    pickPicture();
    drag([180, 160], [300, 700]);
    expect(holder("a").items).toHaveLength(0);
    const loose = shapes().find((s) => s.type === "loose")!;
    expect(loose).toBeTruthy();
    expect(loose.items.map((item) => item.id)).toEqual(["pic"]);
    expect(past()).toBe(1);
    act(() => store().undo());
    expect(shapes().some((s) => s.type === "loose")).toBe(false);
    expect(holder("a").items).toHaveLength(1);
  });

  it("moves a loose item by a short drag, without leaving a copy of its shape", () => {
    open();
    pickPicture();
    drag([180, 160], [300, 700]);
    const loose = () => shapes().filter((s) => s.type === "loose");
    const { id, x } = loose()[0]!;
    // The press stays within the item's own box, 24 screen px to the right.
    drag([310, 710], [334, 710]);
    expect(loose()).toHaveLength(1);
    expect(loose()[0]!.id).toBe(id);
    expect(loose()[0]!.x).toBeGreaterThan(x);
  });

  it("does not let a viewer move it", () => {
    open(false);
    pickPicture();
    drag([180, 160], [252, 184]);
    expect(holder("a").items[0]).toMatchObject({ x: 24, y: 24 });
    expect(past()).toBe(0);
  });
});

describe("the keyboard", () => {
  it("moves, resizes and deletes the selected item", () => {
    open();
    pickPicture();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(holder("a").items[0]).toMatchObject({ x: 48 });
    fireEvent.keyDown(window, { key: "ArrowDown", shiftKey: true });
    expect(holder("a").items[0]).toMatchObject({ h: 96 });
    fireEvent.keyDown(window, { key: "Delete" });
    expect(holder("a").items).toHaveLength(0);
    expect(holder("a")).toBeTruthy();
  });
});

describe("resizing a shape", () => {
  it("scales what is in it", () => {
    open();
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    // Shift and an arrow resize from the bottom right: 360 → 384 px wide.
    fireEvent.keyDown(window, { key: "ArrowRight", shiftKey: true });
    const item = holder("a").items[0]!;
    expect(holder("a").w).toBe(384);
    expect(item.w).toBe(Math.round((120 * 384) / 360));
    expect(past()).toBe(1);
  });
});

describe("the item's bar", () => {
  it("edits the alt text as one undo step, and Decorative clears it", async () => {
    open();
    pickPicture();
    fireEvent.click(screen.getByRole("button", { name: "Alt text" }));
    const field = await screen.findByLabelText("Text alternative");
    // Decorative at first: the picture has no words.
    expect((field as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("switch", { name: "Decorative" }));
    fireEvent.change(screen.getByLabelText("Text alternative"), { target: { value: "A" } });
    fireEvent.change(screen.getByLabelText("Text alternative"), { target: { value: "A speaker" } });
    expect((holder("a").items[0] as { alt: string }).alt).toBe("A speaker");
    expect(past()).toBe(1);
    fireEvent.click(screen.getByRole("switch", { name: "Decorative" }));
    expect((holder("a").items[0] as { alt: string }).alt).toBe("");
  });

  it("deletes the item from the bar and from its own button", () => {
    open();
    pickPicture();
    fireEvent.click(
      within(screen.getByRole("toolbar", { name: "Image, item tools" })).getByRole("button", {
        name: "Delete",
      }),
    );
    expect(holder("a").items).toHaveLength(0);
    act(() => store().undo());
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    fireEvent.click(screen.getByTitle("Delete Image"));
    expect(holder("a").items).toHaveLength(0);
  });
});

describe("dropping a file", () => {
  const file = new File([new Uint8Array([1])], "speaker.png", { type: "image/png" });
  const stored = { kind: "image", url: "/assets/speaker.png", bytes: 1, originalBytes: 1 };
  // jsdom has no DragEvent, so the pointer's place is put on the event by hand.
  const dropAt = (x: number, y: number, files = [file]) =>
    fireEvent(
      workspace,
      Object.assign(createEvent.drop(workspace, { dataTransfer: { files, types: ["Files"] } }), {
        ...screenAt(x, y),
      }),
    );

  it("fills an empty picture slot with it, as one undo step", async () => {
    upload.mockResolvedValue(stored);
    open();
    dropAt(180, 160);
    await waitFor(() =>
      expect((holder("a").items[0] as { assetId: string }).assetId).not.toBeNull(),
    );
    const assetId = (holder("a").items[0] as { assetId: string }).assetId;
    expect(store().doc!.assets[assetId]).toMatchObject({
      kind: "image",
      url: "/assets/speaker.png",
    });
    expect(past()).toBe(1);
    act(() => store().undo());
    expect((holder("a").items[0] as { assetId: string | null }).assetId).toBeNull();
    expect(Object.keys(store().doc!.assets)).not.toContain(assetId);
  });

  it("adds a new picture to the shape it lands on", async () => {
    upload.mockResolvedValue(stored);
    open();
    dropAt(648, 216);
    await waitFor(() => expect(holder("b").items).toHaveLength(1));
    expect(holder("b").items[0]).toMatchObject({ type: "image" });
    expect(past()).toBe(1);
  });

  it("makes a loose shape when it lands on bare page", async () => {
    upload.mockResolvedValue(stored);
    open();
    dropAt(300, 800);
    await waitFor(() => expect(shapes().some((s) => s.type === "loose")).toBe(true));
    expect(past()).toBe(1);
  });

  it("says why a file was refused, and changes nothing", async () => {
    upload.mockRejectedValue(new Error("That file type is not accepted."));
    open();
    dropAt(180, 160);
    expect(await screen.findByText("That file type is not accepted.")).toBeTruthy();
    expect(past()).toBe(0);
  });

  it("ignores a drop from a viewer", () => {
    open(false);
    dropAt(180, 160);
    expect(upload).not.toHaveBeenCalled();
  });
});

describe("layering", () => {
  it("brings the selected shape forward and sends it back, one place and one undo step each", () => {
    open();
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    const bar = () => screen.getByRole("toolbar", { name: "Alpha, shape tools" });
    const press = (name: string) => fireEvent.click(within(bar()).getByRole("button", { name }));
    const order = () => shapes().map((s) => s.id);
    expect(within(bar()).getByRole("button", { name: "Backward" })).toHaveProperty(
      "disabled",
      true,
    );
    press("Forward");
    expect(order()).toEqual(["b", "a"]);
    expect(within(bar()).getByRole("button", { name: "Forward" })).toHaveProperty("disabled", true);
    press("Backward");
    expect(order()).toEqual(["a", "b"]);
    expect(past()).toBe(2);
  });

  it("does the same for an item inside its shape", () => {
    open();
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    const bar = screen.getByRole("toolbar", { name: "Alpha, shape tools" });
    fireEvent.click(within(bar).getByRole("button", { name: "Button" }));
    const ids = holder("a").items.map((item) => item.id);
    fireEvent.click(screen.getByRole("button", { name: "Backward" }));
    expect(holder("a").items.map((item) => item.id)).toEqual([ids[1], ids[0]]);
  });
});

describe("a send button", () => {
  const openPanel = () => {
    open();
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    const bar = screen.getByRole("toolbar", { name: "Alpha, shape tools" });
    fireEvent.click(within(bar).getByRole("button", { name: "Button" }));
    fireEvent.click(screen.getByRole("button", { name: "Action" }));
  };

  it("says why it is disabled, and adds the field it needs to its own shape", () => {
    openPanel();
    expect(screen.getByText(/With no action the button is disabled/)).toBeDefined();
    fireEvent.change(screen.getByLabelText("When clicked"), { target: { value: "form" } });
    expect(screen.getByText(/This shape has no email field/)).toBeDefined();
    const before = past();
    fireEvent.click(screen.getByRole("button", { name: "Add an email field" }));
    expect(past()).toBe(before + 1);
    expect(screen.queryByText(/This shape has no email field/)).toBeNull();
    const items = holder("a").items;
    const field = items.find((item) => item.type === "field")!;
    const button = items.find((item) => item.type === "button")!;
    // Clear of the button, and inside the shape.
    expect(field.y + field.h <= button.y || field.y >= button.y + button.h).toBe(true);
    expect(field.y + field.h).toBeLessThanOrEqual(holder("a").h);
    expect(field.x + field.w).toBeLessThanOrEqual(holder("a").w);
  });
});

describe("the panels of a gallery", () => {
  const panel = (id: string, heading: string) => ({
    id,
    heading,
    text: "",
    assetId: null,
    bg: "#10131c",
    fg: "#ffffff",
  });
  const panels = () => {
    const item = holder("a").items[0]!;
    return item.type === "track" ? item.panels.map((each) => each.heading) : [];
  };

  it("are edited, added, reordered and removed from the item's bar", () => {
    open();
    act(() =>
      store().edit((doc) => {
        doc.pages[0]!.canvas!.shapes[0]!.items = [
          {
            id: "pic",
            type: "track",
            x: 24,
            y: 24,
            w: 120,
            h: 80,
            panels: [panel("one", "Kitchen"), panel("two", "Bike")],
          },
        ];
      }),
    );
    pickPicture();
    const bar = screen.getByRole("toolbar", { name: "Gallery, item tools" });
    fireEvent.click(within(bar).getByRole("button", { name: "Panels" }));

    fireEvent.change(screen.getAllByLabelText("Heading")[0]!, { target: { value: "Desk" } });
    expect(panels()).toEqual(["Desk", "Bike"]);
    fireEvent.click(screen.getByRole("button", { name: "Add a panel" }));
    expect(panels()).toEqual(["Desk", "Bike", "Panel 3"]);
    fireEvent.click(screen.getByRole("button", { name: "Move Panel 3 up" }));
    expect(panels()).toEqual(["Desk", "Panel 3", "Bike"]);
    fireEvent.click(screen.getByRole("button", { name: "Remove Panel 1" }));
    expect(panels()).toEqual(["Panel 3", "Bike"]);
    act(() => store().undo());
    expect(panels()).toEqual(["Desk", "Panel 3", "Bike"]);
  });
});

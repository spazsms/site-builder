import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canvasSite, shape, textItem } from "../../../../packages/schema/testing/canvas";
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

/** Alpha (96, 96, 360×216) holds a text at page (120, 120, 240×48); Beta is a sphere next to it. */
const open = (canEdit = true, more: Record<string, unknown> = {}) => {
  const doc = canvasSite();
  doc.pages[0]!.canvas!.shapes = [
    shape("a", [{ ...textItem("t", "Hello"), ...more }], {
      name: "Alpha",
      x: 96,
      y: 96,
      w: 360,
      h: 216,
    }),
    shape("b", [], { name: "Beta", x: 528, y: 96, w: 240, h: 240, type: "sphere" }),
  ];
  store().setRole(canEdit ? "editor" : "viewer");
  store().open(doc);
  // Strict mode, as the dev server runs it: effects run, are cleaned up and run again.
  render(
    <StrictMode>
      <Harness canEdit={canEdit} />
    </StrictMode>,
  );
  workspace = screen.getByRole("main", { name: "Workspace" });
};
const words = () => (holder("a").items[0] as { text: string }).text;
const text = () => holder("a").items[0] as Record<string, unknown>;

/** Selects Alpha, then its text. */
const pickText = () => {
  pointer("pointerDown", 300, 280);
  pointer("pointerUp", 300, 280);
  pointer("pointerDown", 180, 140);
  pointer("pointerUp", 180, 140);
};
const field = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Text" });
const type = (value: string) => fireEvent.change(field(), { target: { value } });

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

describe("editing a text in place", () => {
  it("opens on a double click, and Escape ends it with all the typing as one undo step", () => {
    open();
    fireEvent.doubleClick(workspace, screenAt(180, 140));
    expect(field().value).toBe("Hello");
    type("Hello w");
    type("Hello wor");
    type("Hello world");
    // The words are not in the document until editing ends: that is the one step.
    expect(words()).toBe("Hello");
    expect(past()).toBe(0);
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Text" })).toBeNull();
    expect(words()).toBe("Hello world");
    expect(past()).toBe(1);
    act(() => store().undo());
    expect(words()).toBe("Hello");
  });

  it("opens on Enter for a selected text, and a text that was not changed is not a step", () => {
    open();
    pickText();
    fireEvent.keyDown(window, { key: "Enter" });
    expect(field().value).toBe("Hello");
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Text" })).toBeNull();
    expect(past()).toBe(0);
    // Escape in the box ends the editing only: the text is still selected.
    expect(store().selection.itemId).toBe("t");
  });

  it("does not take Enter that is meant for a button", () => {
    open();
    pickText();
    const bar = screen.getByRole("toolbar", { name: "Hello, item tools" });
    fireEvent.keyDown(within(bar).getByRole("button", { name: "Delete" }), { key: "Enter" });
    expect(screen.queryByRole("textbox", { name: "Text" })).toBeNull();
  });

  it("keeps the words when a click elsewhere ends it", () => {
    open();
    fireEvent.doubleClick(workspace, screenAt(180, 140));
    type("Changed");
    fireEvent.blur(field());
    expect(words()).toBe("Changed");
    expect(past()).toBe(1);
  });

  it("keeps the words when another item is picked while it is open", () => {
    open();
    fireEvent.doubleClick(workspace, screenAt(180, 140));
    type("Changed");
    // The list row of the same item, then of the shape: the selection moves away.
    pointer("pointerDown", 700, 700);
    pointer("pointerUp", 700, 700);
    expect(words()).toBe("Changed");
  });

  it("pastes only the words, whatever the clipboard holds", () => {
    open();
    fireEvent.doubleClick(workspace, screenAt(180, 140));
    field().setSelectionRange(5, 5);
    const clipboard = {
      getData: (kind: string) =>
        kind === "text/html" ? "<b onclick=alert(1)>, big</b><script>x</script>" : ", big\r\nworld",
    };
    fireEvent.paste(field(), { clipboardData: clipboard });
    expect(field().value).toBe("Hello, big\nworld");
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(words()).toBe("Hello, big\nworld");
    expect(words()).not.toContain("<");
  });

  it("starts from the list: a second press on the selected text row edits it", () => {
    open();
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    const row = () => screen.getByRole("button", { name: "Hello", pressed: false });
    fireEvent.click(row());
    expect(screen.queryByRole("textbox", { name: "Text" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Hello", pressed: true }));
    expect(field().value).toBe("Hello");
  });

  it("is not offered to a viewer", () => {
    open(false);
    fireEvent.doubleClick(workspace, screenAt(180, 140));
    expect(screen.queryByRole("textbox", { name: "Text" })).toBeNull();
  });
});

describe("the text controls", () => {
  const bar = () => screen.getByRole("toolbar", { name: "Hello, item tools" });

  it("change the font, size, colour, alignment and wrap, one edit each", () => {
    open();
    pickText();
    fireEvent.change(within(bar()).getByLabelText("Font"), { target: { value: "Fraunces" } });
    expect(text()).toMatchObject({ font: "Fraunces" });
    fireEvent.change(within(bar()).getByLabelText("Font"), { target: { value: "" } });
    expect(text()).toMatchObject({ font: null });

    const size = (text() as { size: number }).size;
    fireEvent.click(within(bar()).getByRole("button", { name: "Larger" }));
    expect(text()).toMatchObject({ size: size + 1 });
    fireEvent.click(within(bar()).getByRole("button", { name: "Smaller" }));
    expect(text()).toMatchObject({ size });

    fireEvent.click(within(bar()).getByRole("button", { name: "Align centre" }));
    expect(text()).toMatchObject({ align: "center" });
    expect(
      within(bar()).getByRole("button", { name: "Align centre" }).getAttribute("aria-pressed"),
    ).toBe("true");

    const wrap = (text() as { wrap: boolean }).wrap;
    fireEvent.click(within(bar()).getByRole("button", { name: wrap ? "Wrap on" : "Wrap off" }));
    expect(text()).toMatchObject({ wrap: !wrap });
  });

  it("apply a typed size when it is left, and keep it between 8 and 200", () => {
    open();
    pickText();
    const input = within(bar()).getByLabelText("Font size in pixels");
    fireEvent.change(input, { target: { value: "1" } });
    fireEvent.change(input, { target: { value: "18" } });
    // Nothing yet: "18" was not passed through "1".
    expect(text()).toMatchObject({ size: 36 });
    fireEvent.blur(input);
    expect(text()).toMatchObject({ size: 18 });
    fireEvent.change(input, { target: { value: "900" } });
    fireEvent.blur(input);
    expect(text()).toMatchObject({ size: 200 });
  });

  it("make a drag of the colour picker one undo step", () => {
    open();
    pickText();
    const colour = within(bar()).getByLabelText("Font colour");
    fireEvent.change(colour, { target: { value: "#aa0000" } });
    fireEvent.change(colour, { target: { value: "#bb0000" } });
    fireEvent.change(colour, { target: { value: "#cc0000" } });
    expect(text()).toMatchObject({ color: "#cc0000" });
    expect(past()).toBe(1);
  });

  it("warn about low contrast, quietly, and stop warning when it reads", () => {
    open(true, { color: null, size: 16 });
    pickText();
    expect(screen.queryByText(/Low contrast/)).toBeNull();
    fireEvent.change(within(bar()).getByLabelText("Font colour"), { target: { value: "#C6CEDB" } });
    expect(screen.getByText(/^Low contrast/).textContent).toBe(
      "Low contrast: 1.6:1. This text needs 4.5:1 to be easy to read.",
    );
    fireEvent.change(within(bar()).getByLabelText("Font colour"), { target: { value: "#10131c" } });
    expect(screen.queryByText(/Low contrast/)).toBeNull();
  });
});

describe("the background of a shape", () => {
  const openFill = () => {
    pointer("pointerDown", 300, 280);
    pointer("pointerUp", 300, 280);
    fireEvent.click(screen.getByRole("button", { name: "Fill" }));
    return screen.findByRole("group", { name: "Background" });
  };

  it("offers Transparent, three rows of swatches, any colour and a hex code", async () => {
    open();
    const popover = await openFill();
    expect(within(popover).getByRole("button", { name: "Transparent" })).toBeTruthy();
    expect(within(popover).getAllByRole("button", { name: /^Background #/ })).toHaveLength(18);
    expect(within(popover).getByLabelText("Any colour")).toBeTruthy();
    expect(within(popover).getByLabelText("Hex code")).toBeTruthy();
  });

  it("fills with a typed hex code once it is whole", async () => {
    open();
    const popover = await openFill();
    const hex = within(popover).getByLabelText("Hex code");
    fireEvent.change(hex, { target: { value: "#12ab" } });
    expect(past()).toBe(0);
    fireEvent.change(hex, { target: { value: "12ABCD" } });
    expect(holder("a").fill).toBe("#12abcd");
    expect(past()).toBe(1);
  });

  it("fills with a swatch and clears with Transparent, each one undo step", async () => {
    open();
    const popover = await openFill();
    fireEvent.click(within(popover).getByRole("button", { name: "Background #C9D2FF" }));
    expect(holder("a").fill).toBe("#c9d2ff");
    expect(past()).toBe(1);
    fireEvent.click(within(popover).getByRole("button", { name: "Transparent" }));
    expect(holder("a").fill).toBeNull();
    expect(past()).toBe(2);
  });

  it("takes any colour, a drag of the picker being one undo step", async () => {
    open();
    const popover = await openFill();
    const any = within(popover).getByLabelText("Any colour");
    fireEvent.change(any, { target: { value: "#112233" } });
    fireEvent.change(any, { target: { value: "#223344" } });
    expect(holder("a").fill).toBe("#223344");
    expect(past()).toBe(1);
  });

  it("makes the text's contrast follow the new background", async () => {
    open(true, { color: "#ffffff", size: 16 });
    const popover = await openFill();
    fireEvent.click(within(popover).getByRole("button", { name: "Background #FFFFFF" }));
    pointer("pointerDown", 180, 140);
    pointer("pointerUp", 180, 140);
    expect(screen.getByText(/^Low contrast/).textContent).toMatch(/^Low contrast: 1\.0:1/);
  });
});

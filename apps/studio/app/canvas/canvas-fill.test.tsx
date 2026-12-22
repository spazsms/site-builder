// @vitest-environment jsdom
import type { FillResult } from "@site-builder/contract";
import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canvasSite, shape } from "../../../../packages/schema/testing/canvas";
import { useEditor } from "../lib/editor-store";
import type { EditorSession } from "../lib/use-editor-session";
import CanvasEditor from "./canvas-editor";

interface Fake {
  provider: { fillShape?: () => void };
  answer: (result: unknown) => void;
  fail: (error: unknown) => void;
}
const fill = vi.hoisted((): Fake => ({ provider: {}, answer: () => {}, fail: () => {} }));
vi.mock("../components/session-dialogs", () => ({ SessionDialogs: () => null }));
vi.mock("@site-builder/sdk/react", () => ({
  useUploadAsset: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useFillShape: () => ({
    mutateAsync: () =>
      new Promise((resolve, reject) => {
        fill.answer = resolve;
        fill.fail = reject;
      }),
  }),
}));
vi.mock("../lib/data", () => ({
  provider: fill.provider,
  queryClient: {},
  auth: null,
  SITE_ID: "site_blank",
}));

const store = () => useEditor.getState();
const holder = () => store().doc!.pages[0]!.canvas!.shapes.find((s) => s.id === "a");
const past = () => useEditor.temporal.getState().pastStates.length;
const dark: FillResult = { kind: "fill", fill: "#10131c" };

function Harness() {
  const doc = useEditor((s) => s.doc)!;
  const page = doc.pages[0]!;
  const session = {
    siteId: "site_blank",
    doc,
    page,
    me: null,
    role: "editor",
    canEdit: true,
    canStructure: true,
    saveStatus: "saved",
    undo: store().undo,
    redo: store().redo,
    canUndo: false,
    canRedo: false,
    dialog: null,
    openDialog: () => {},
    closeDialog: () => {},
  } as unknown as EditorSession;
  return (
    <TooltipProvider>
      <CanvasEditor session={session} doc={doc} page={page} />
    </TooltipProvider>
  );
}

const open = () => {
  const doc = canvasSite();
  doc.pages[0]!.canvas!.shapes = [shape("a", [], { x: 96, y: 96, w: 360, h: 216 })];
  store().setRole("editor");
  store().open(doc);
  render(<Harness />);
  act(() => store().selectShape("a"));
};
const type = (text: string) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const settle = (run: () => void) =>
  act(() => {
    run();
    return Promise.resolve();
  });

beforeEach(() => {
  fill.provider.fillShape = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { value: 1440, configurable: true });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { value: 900, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the prompt box", () => {
  it("is not there without fillShape", () => {
    delete fill.provider.fillShape;
    open();
    expect(screen.queryByRole("button", { name: "Fill shape" })).toBeNull();
  });

  it("applies an answer to the shape as it is then, as one undo step", async () => {
    open();
    type("make it dark");
    const before = past();
    press("Fill shape");
    expect(screen.getByText("Claude is filling this rectangle", { selector: "p" })).toBeTruthy();
    act(() =>
      store().edit((draft) => {
        draft.pages[0]!.canvas!.shapes[0]!.x = 240;
      }),
    );
    await settle(() => fill.answer(dark));
    expect(holder()).toMatchObject({ x: 240, fill: "#10131c" });
    expect(past()).toBe(before + 2);
    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("");
    act(() => store().undo());
    expect(holder()).toMatchObject({ x: 240, fill: null });
  });

  it("leaves the shape alone when stopped", async () => {
    open();
    type("make it dark");
    press("Fill shape");
    press("Stop");
    await settle(() => fill.answer(dark));
    expect(holder()!.fill).toBeNull();
    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("make it dark");
  });

  it("applies nothing to a shape deleted while it was filled", async () => {
    open();
    type("make it dark");
    press("Fill shape");
    act(() =>
      store().edit((draft) => {
        draft.pages[0]!.canvas!.shapes = [];
      }),
    );
    const before = past();
    await settle(() => fill.answer(dark));
    expect(holder()).toBeUndefined();
    expect(past()).toBe(before);
  });

  it("keeps the words after an error", async () => {
    open();
    type("demo error");
    press("Fill shape");
    await settle(() => fill.fail(new Error("no")));
    expect(screen.getByRole("alert").textContent).toBe("Something went wrong. Try again.");
    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("demo error");
  });
});

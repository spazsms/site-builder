import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canvasSite } from "../../../../packages/schema/testing/canvas";
import { useEditor } from "../lib/editor-store";
import type { EditorSession } from "../lib/use-editor-session";
import CanvasEditor from "./canvas-editor";

vi.mock("../components/session-dialogs", () => ({ SessionDialogs: () => null }));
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
const past = () => useEditor.temporal.getState().pastStates.length;

function Harness({ role }: { role: "owner" | "editor" }) {
  const doc = useEditor((s) => s.doc)!;
  const page = doc.pages[0]!;
  const session = {
    siteId: "site_blank",
    doc,
    page,
    me: null,
    role,
    canEdit: true,
    canStructure: true,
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

const open = (role: "owner" | "editor") => {
  store().setRole(role);
  store().open(canvasSite());
  render(<Harness role={role} />);
  fireEvent.click(screen.getByRole("button", { name: "Theme" }));
  return screen.getByRole("complementary", { name: "Site theme" });
};

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private callback: (entries: unknown[]) => void) {}
      observe() {
        this.callback([]);
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.className = "";
});

describe("the theme panel", () => {
  it("has the design's controls, and the site's own values in them", () => {
    const panel = open("owner");
    const theme = store().doc!.theme;
    expect(within(panel).getByLabelText<HTMLInputElement>("Background").value).toBe(
      theme.colors.bg,
    );
    expect(within(panel).getByLabelText<HTMLInputElement>("Text").value).toBe(theme.colors.ink);
    expect(within(panel).getByLabelText<HTMLInputElement>("Accent").value).toBe(
      theme.colors.accent,
    );
    expect(within(panel).getByLabelText<HTMLSelectElement>("Heading font").value).toBe("Unbounded");
    expect(within(panel).getByRole("slider", { name: "Corner radius" })).toBeTruthy();
    expect(within(panel).getByText("16 px")).toBeTruthy();
    expect(within(panel).getByRole("radio", { name: "Full" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("changes the theme of the document, and a drag of a colour is one undo step", () => {
    const panel = open("owner");
    const accent = within(panel).getByLabelText("Accent");
    fireEvent.change(accent, { target: { value: "#112233" } });
    fireEvent.change(accent, { target: { value: "#445566" } });
    expect(store().doc!.theme.colors.accent).toBe("#445566");
    expect(past()).toBe(1);
    fireEvent.change(within(panel).getByLabelText("Heading font"), {
      target: { value: "Fraunces" },
    });
    fireEvent.click(within(panel).getByRole("radio", { name: "Off" }));
    expect(store().doc!.theme).toMatchObject({ fonts: { heading: "Fraunces" }, motion: "off" });
    expect(past()).toBe(3);
    store().undo();
    store().undo();
    store().undo();
    expect(store().doc!.theme.colors.accent).toBe(canvasSite().theme.colors.accent);
  });

  it("is shown disabled to a role that may not change the theme, and changes nothing", () => {
    const panel = open("editor");
    expect(within(panel).getByLabelText<HTMLInputElement>("Accent").disabled).toBe(true);
    expect(within(panel).getByLabelText<HTMLSelectElement>("Heading font").disabled).toBe(true);
    expect(within(panel).getByRole("radio", { name: "Off" }).hasAttribute("disabled")).toBe(true);
    expect(within(panel).getByText("Only an owner or an admin can change this.")).toBeTruthy();
    // The store refuses it too, whatever the panel does.
    store().edit(
      (draft) => {
        draft.theme.motion = "off";
      },
      undefined,
      "site",
    );
    expect(store().doc!.theme.motion).toBe("full");
  });
});

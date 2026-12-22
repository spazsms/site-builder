// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canvasSite } from "../../../../packages/schema/testing/canvas";
import { ConnectDialog } from "./connect-dialog";
import { addCanvasPage } from "./frames";
import { NewPageDialog } from "./new-page-dialog";
import { PageSettingsDialog, type SettingsActions } from "./page-settings-dialog";

afterEach(cleanup);

const noActions = (): SettingsActions => ({
  rename: vi.fn(),
  setPath: vi.fn(),
  setDescription: vi.fn(),
  resize: vi.fn(),
  remove: vi.fn(),
});

describe("What kind of page is this?", () => {
  const hint = { page: "Page 2", modal: "Modal 2" };

  it("creates nothing until a kind is chosen, then offers that kind's sizes", () => {
    const onCreate = vi.fn();
    render(<NewPageDialog hint={hint} onCreate={onCreate} onClose={() => {}} />);
    const create = screen.getByRole<HTMLButtonElement>("button", { name: "Create page" });
    expect(create.disabled).toBe(true);
    expect(screen.queryByText("Size template")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Modal/ }));
    expect(screen.getByPlaceholderText("Modal 2")).toBeTruthy();
    for (const name of ["Message", "Form", "Showcase", "Tall"]) {
      expect(screen.getByRole("button", { name: new RegExp(name) })).toBeTruthy();
    }
    expect(screen.getByText("480 by 360")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Form/ }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Pre-order " } });
    fireEvent.click(screen.getByRole("button", { name: "Create modal" }));
    expect(onCreate).toHaveBeenCalledWith({
      kind: "modal",
      name: "Pre-order",
      size: { name: "Form", w: 480, h: 528 },
    });
  });

  it("drops a size chosen for one kind when the other is picked", () => {
    const onCreate = vi.fn();
    render(<NewPageDialog hint={hint} onCreate={onCreate} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Modal/ }));
    fireEvent.click(screen.getByRole("button", { name: /Tall/ }));
    fireEvent.click(screen.getByRole("button", { name: /Standalone page/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create page" }));
    expect(onCreate).toHaveBeenCalledWith({ kind: "page", name: "", size: null });
  });
});

describe("page and modal settings", () => {
  it("refuses a path that another page uses, with v1's message, and does not save it", () => {
    const doc = canvasSite();
    addCanvasPage(doc, { id: "page_about", name: "About", path: "/about" });
    const actions = noActions();
    render(
      <PageSettingsDialog doc={doc} page={doc.pages[1]!} actions={actions} onClose={() => {}} />,
    );
    const address = screen.getByLabelText("Address");
    fireEvent.change(address, { target: { value: "/" } });
    expect(screen.getByText("Another page already uses this path.")).toBeTruthy();
    expect(actions.setPath).not.toHaveBeenCalled();
    fireEvent.change(address, { target: { value: "/story" } });
    expect(actions.setPath).toHaveBeenCalledWith("/story");
  });

  it("keeps the home page: its address is fixed and it cannot be deleted", () => {
    const doc = canvasSite();
    addCanvasPage(doc, { id: "page_about", name: "About", path: "/about" });
    const { unmount } = render(
      <PageSettingsDialog
        doc={doc}
        page={doc.pages[0]!}
        actions={noActions()}
        onClose={() => {}}
      />,
    );
    expect(screen.getByLabelText<HTMLInputElement>("Address").disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Delete page" })).toBeNull();
    unmount();
    const actions = noActions();
    render(
      <PageSettingsDialog doc={doc} page={doc.pages[1]!} actions={actions} onClose={() => {}} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete page" }));
    expect(actions.remove).toHaveBeenCalled();
  });

  it("edits the search description, and does not save an empty page name", () => {
    const doc = canvasSite();
    const actions = noActions();
    render(
      <PageSettingsDialog doc={doc} page={doc.pages[0]!} actions={actions} onClose={() => {}} />,
    );
    fireEvent.change(screen.getByLabelText("Search description"), {
      target: { value: "A speaker" },
    });
    expect(actions.setDescription).toHaveBeenCalledWith("A speaker");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "" } });
    expect(actions.rename).not.toHaveBeenCalled();
    expect(screen.getByText("Give the page a name of 1 to 70 characters.")).toBeTruthy();
  });

  it("shows a modal's size, what opens it, and resizes by template", () => {
    const doc = canvasSite();
    const actions = noActions();
    render(
      <PageSettingsDialog
        doc={doc}
        page={doc.pages[0]!}
        modal={doc.modals[0]}
        actions={actions}
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole("heading", { name: "Modal settings" })).toBeTruthy();
    expect(screen.getByText("480 by 336. Opened by “Pre-order Mote”")).toBeTruthy();
    expect(screen.queryByLabelText("Address")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Showcase/ }));
    expect(actions.resize).toHaveBeenCalledWith(expect.objectContaining({ w: 768, h: 528 }));
    fireEvent.click(screen.getByRole("button", { name: /No template/ }));
    expect(actions.resize).toHaveBeenLastCalledWith({ w: 480, h: 360 });
  });
});

describe("Connect a modal", () => {
  const show = (doc = canvasSite(), more: Partial<Parameters<typeof ConnectDialog>[0]> = {}) => {
    const props = { onPick: vi.fn(), onCreate: vi.fn(), onClose: vi.fn() };
    render(
      <ConnectDialog
        doc={doc}
        kind="modal"
        subject="“Pre-order Mote”"
        openPageId="home"
        current="preorder"
        {...props}
        {...more}
      />,
    );
    return props;
  };

  it("asks which modal the item opens and marks the connected one", () => {
    show();
    expect(screen.getByRole("heading", { name: "Connect a modal" })).toBeTruthy();
    expect(screen.getByText("Which modal should “Pre-order Mote” open?")).toBeTruthy();
    const row = screen.getByRole("button", { name: /Pre-order/ });
    expect(row.getAttribute("aria-pressed")).toBe("true");
    expect(within(row).getByText("Connected")).toBeTruthy();
    expect(within(row).getByText("480 by 336")).toBeTruthy();
  });

  it("picks a modal, or makes a new one", () => {
    const doc = canvasSite();
    const props = show(doc, { current: null });
    fireEvent.click(screen.getByRole("button", { name: /Pre-order/ }));
    expect(props.onPick).toHaveBeenCalledWith("preorder");
    fireEvent.click(screen.getByRole("button", { name: "Create a new modal" }));
    expect(props.onCreate).toHaveBeenCalled();
  });

  it("lists the other pages, not the open one, for a page", () => {
    const doc = canvasSite();
    addCanvasPage(doc, { id: "page_about", name: "About", path: "/about" });
    show(doc, { kind: "page", current: null });
    expect(screen.getByRole("heading", { name: "Connect a page" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /About/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Mote/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Create a new page" })).toBeTruthy();
  });

  it("says so when there is nothing to connect to yet", () => {
    const doc = canvasSite();
    doc.modals = [];
    show(doc, { current: null });
    expect(
      screen.getByText("There are no modals yet. Create one and it will be connected for you."),
    ).toBeTruthy();
  });
});

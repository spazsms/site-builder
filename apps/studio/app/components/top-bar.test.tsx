import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TopBar } from "./top-bar";

const show = (
  me: Parameters<typeof TopBar>[0]["me"],
  history: {
    canUndo?: boolean;
    canRedo?: boolean;
    onUndo?: () => void;
    onRedo?: () => void;
    onOpenMedia?: () => void;
    onOpenMembers?: () => void;
    onPublish?: () => void;
    onOpenHistory?: () => void;
    onOpenSubmissions?: () => void;
  } = {},
) =>
  render(
    <TooltipProvider>
      <TopBar
        siteName="Kestrel"
        pageName="Home"
        accent="#ff4a3d"
        saveStatus="saved"
        me={me}
        canUndo={history.canUndo ?? false}
        canRedo={history.canRedo ?? false}
        onUndo={history.onUndo ?? (() => {})}
        onRedo={history.onRedo ?? (() => {})}
        onOpenMedia={history.onOpenMedia ?? (() => {})}
        onOpenMembers={history.onOpenMembers ?? (() => {})}
        onPublish={history.onPublish ?? (() => {})}
        onOpenHistory={history.onOpenHistory ?? (() => {})}
        onOpenSubmissions={history.onOpenSubmissions ?? (() => {})}
      />
    </TooltipProvider>,
  );

afterEach(cleanup);

describe("TopBar", () => {
  it("shows the breadcrumb, the user's initials and role", () => {
    show({ user: { id: "u1", name: "Maya Reed" }, role: "admin" });
    expect(screen.getByRole("banner").textContent).toContain("Studio");
    expect(screen.getByText("Kestrel")).toBeDefined();
    expect(screen.getByText("Home")).toBeDefined();
    expect(screen.getByText("MR")).toBeDefined();
    expect(screen.getByText("admin")).toBeDefined();
  });

  it("shows the site's accent colour in the site badge", () => {
    show(null);
    expect(screen.getByTestId("accent-swatch").style.backgroundColor).toBe("rgb(255, 74, 61)");
  });

  it("disables what later steps wire up, and labels the icon buttons", () => {
    show({ user: { id: "u1", name: "Maya Reed" }, role: "owner" });
    for (const name of ["Undo", "Redo", "Preview"]) {
      expect(screen.getByRole("button", { name })).toHaveProperty("disabled", true);
    }
  });

  it("opens the publish dialog", () => {
    const onPublish = vi.fn();
    show({ user: { id: "u1", name: "Maya Reed" }, role: "admin" }, { onPublish });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(onPublish.mock.calls.length).toBe(1);
  });

  it.each([
    ["owner", true],
    ["admin", true],
    ["editor", false],
    ["viewer", false],
  ] as const)("%s sees the Publish button: %s", (role, shown) => {
    show({ user: { id: "u1", name: "Maya Reed" }, role });
    expect(screen.queryByRole("button", { name: "Publish" }) !== null).toBe(shown);
  });

  it.each(["owner", "admin", "editor", "viewer"] as const)("%s sees History", (role) => {
    const onOpenHistory = vi.fn();
    show({ user: { id: "u1", name: "Maya Reed" }, role }, { onOpenHistory });
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    expect(onOpenHistory.mock.calls.length).toBe(1);
  });

  it.each([
    ["owner", true],
    ["admin", true],
    ["editor", false],
    ["viewer", false],
  ] as const)("%s sees the Submissions button: %s", (role, shown) => {
    const onOpenSubmissions = vi.fn();
    show({ user: { id: "u1", name: "Maya Reed" }, role }, { onOpenSubmissions });
    const button = screen.queryByRole("button", { name: "Submissions" });
    expect(button !== null).toBe(shown);
    if (button) fireEvent.click(button);
    expect(onOpenSubmissions.mock.calls.length).toBe(shown ? 1 : 0);
  });

  it("hides Publish when nobody is signed in", () => {
    show(null);
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
    expect(screen.queryByText("admin")).toBeNull();
  });

  it("opens the media library", () => {
    const onOpenMedia = vi.fn();
    show(null, { onOpenMedia });
    fireEvent.click(screen.getByRole("button", { name: "Media" }));
    expect(onOpenMedia.mock.calls.length).toBe(1);
  });

  it("shows the save status", () => {
    show(null);
    expect(screen.getByRole("status").textContent).toBe("Draft saved");
  });

  it("enables undo and redo from the history and calls back", () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    show(null, { canUndo: true, canRedo: true, onUndo, onRedo });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    expect([onUndo.mock.calls.length, onRedo.mock.calls.length]).toEqual([1, 1]);
  });

  it("shows Members to owners and admins only", () => {
    for (const role of ["owner", "admin", "editor", "viewer"] as const) {
      const onOpenMembers = vi.fn();
      show({ user: { id: "u1", name: "Maya Reed" }, role }, { onOpenMembers });
      const button = screen.queryByRole("button", { name: "Members" });
      expect(!!button, role).toBe(role === "owner" || role === "admin");
      if (button) fireEvent.click(button);
      expect(onOpenMembers).toHaveBeenCalledTimes(button ? 1 : 0);
      cleanup();
    }
  });
});

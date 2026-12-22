import type { Frame, Page, SiteDocument } from "@site-builder/schema";
import { snap } from "@site-builder/canvas";
import type { Shape } from "@site-builder/schema";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SessionDialogs } from "../components/session-dialogs";
import { useEditor } from "../lib/editor-store";
import { can } from "../lib/permissions";
import type { EditorSession } from "../lib/use-editor-session";
import { Board, type Device, type ShapeActions } from "./board";
import { PagesPanel, pageLabel } from "./pages-panel";
import { SiteMenu, type MenuItem } from "./site-menu";
import { useStudioTheme } from "./studio-theme";
import { Toolbar } from "./toolbar";
import { TopControls } from "./top-controls";
import {
  addShape,
  newShape,
  putShape,
  removeShape,
  reorderShape,
  setPinned,
  blob,
  type Box,
  type DrawnType,
} from "./shapes";
import { isShapeTool, type Tool } from "./tools";
import { useCanvasKeys } from "./use-canvas-keys";
import { fitView, stepZoom, toPage, type View } from "./view";
import { ZoomPanel } from "./zoom-panel";

/** Before the workspace has a size to fit the page to. */
const UNFITTED: View = { x: 0, y: 0, z: 1 };

/**
 * The editor of a canvas page: the page as a board on a dotted ground, with the panels floating
 * over it. Everything that is not about the page (save, conflict, role, undo, dialogs) comes from
 * the session, which the section editor shares.
 */
export default function CanvasEditor({
  session,
  doc,
  page,
  frame,
}: {
  session: EditorSession;
  doc: SiteDocument;
  page: Page;
  frame: Frame;
}) {
  const { role, canEdit, canUndo, canRedo, undo, redo } = session;
  const [theme, flipTheme] = useStudioTheme();
  const [tool, setTool] = useState<Tool>("select");
  const [device, setDevice] = useState<Device>("desktop");
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [snapOn, setSnapOn] = useState(true);
  // Why the last thing did nothing; clears itself.
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2600);
    return () => clearTimeout(timer);
  }, [notice]);
  const edit = useEditor((s) => s.edit);
  const selectPage = useEditor((s) => s.selectPage);
  const selectShape = useEditor((s) => s.selectShape);
  const selectedId = useEditor((s) => s.selection.shapeId);
  const selected = frame.shapes.find((shape) => shape.id === selectedId) ?? null;

  // Until the person moves or zooms, the page is the fitted one; the zoom button fits it again.
  const fitted = useMemo(() => (size ? fitView(size, frame.w) : UNFITTED), [size, frame.w]);
  const current = view ?? fitted;
  const onView = useCallback(
    (change: (view: View) => View) => setView((previous) => change(previous ?? fitted)),
    [fitted],
  );
  // A viewer has no drawing tools, so a tool left over from a role change must not stay on.
  const activeTool: Tool = canEdit || tool === "select" || tool === "pan" ? tool : "select";

  const change = useCallback(
    (shape: Shape, group?: string) => edit((draft) => putShape(draft, page.id, shape), group),
    [edit, page.id],
  );
  const remove = useCallback(
    (shape: Shape) => edit((draft) => removeShape(draft, page.id, shape.id)),
    [edit, page.id],
  );
  const draw = (type: DrawnType | "free", box: Box, points: [number, number][]) => {
    const added = newShape(frame, type, box, points);
    edit((draft) => addShape(draft, page.id, added));
    selectShape(added.id);
    setTool("select");
  };
  const choose = (next: Tool, keyboard: boolean) => {
    if (keyboard && isShapeTool(next) && canEdit) {
      // Enter or Space on a shape tool draws its default size in the middle of what is in view.
      if (device !== "desktop") return setNotice("Switch to the desktop size to draw");
      const middle = toPage(current, { x: (size?.w ?? 0) / 2, y: (size?.h ?? 0) / 2 });
      const box = defaultBox(next, middle, snapOn);
      return draw(next, box, next === "free" ? blob() : []);
    }
    if (isShapeTool(next) && device !== "desktop")
      return setNotice("Switch to the desktop size to draw");
    setTool(next);
  };
  useCanvasKeys({
    shape: selected,
    snapOn,
    enabled: canEdit && device === "desktop",
    onChange: change,
    onDelete: remove,
    onClear: () => selectShape(null),
  });
  const togglePin = useCallback(
    (id: string) => {
      const shape = frame.shapes.find((candidate) => candidate.id === id);
      if (shape) edit((draft) => setPinned(draft, page.id, id, !shape.pinned));
    },
    [edit, frame.shapes, page.id],
  );
  const actions: ShapeActions = {
    snapOn,
    onSnap: () => setSnapOn((on) => !on),
    onPin: () =>
      selected && edit((draft) => setPinned(draft, page.id, selected.id, !selected.pinned)),
    onDelete: () => selected && remove(selected),
  };

  const items: MenuItem[] = [
    { label: "Media", onSelect: () => session.openDialog("media") },
    ...(can(role, "submissions")
      ? [{ label: "Form submissions", onSelect: () => session.openDialog("submissions") }]
      : []),
    ...(can(role, "members")
      ? [{ label: "Members", onSelect: () => session.openDialog("members") }]
      : []),
    { label: "Version history", onSelect: () => session.openDialog("history") },
    ...(session.onSignOut
      ? [{ label: "Sign out", onSelect: () => void session.onSignOut?.() }]
      : []),
  ];
  return (
    <div className="fixed inset-0 overflow-hidden bg-(--cv-ground) text-foreground">
      <h1 className="sr-only">Editor</h1>
      <Board
        doc={doc}
        pageName={pageLabel(page.path)}
        frame={frame}
        view={current}
        ready={size !== null}
        onView={onView}
        onSize={setSize}
        tool={activeTool}
        device={device}
        showHint={canEdit && frame.shapes.length === 0}
        canEdit={canEdit}
        selectedId={selectedId}
        snapOn={snapOn}
        actions={actions}
        onSelect={selectShape}
        onChange={change}
        onDraw={draw}
      />
      <SiteMenu
        siteName={doc.site.name}
        saveStatus={session.saveStatus}
        canRename={can(role, "site")}
        onRename={(name) =>
          edit(
            (draft) => {
              draft.site.name = name;
            },
            "site:name",
            "site",
          )
        }
        items={items}
      />
      <TopControls
        device={device}
        onDevice={setDevice}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        theme={theme}
        onFlipTheme={flipTheme}
        onPublish={can(role, "publish") ? () => session.openDialog("publish") : undefined}
      />
      <PagesPanel
        doc={doc}
        pageId={page.id}
        frame={frame}
        selectedId={selectedId}
        readOnly={!canEdit}
        onSelectPage={selectPage}
        onSelectShape={selectShape}
        onTogglePin={togglePin}
        onReorder={(from, to) => edit((draft) => reorderShape(draft, page.id, from, to))}
      />
      <Toolbar tool={activeTool} onTool={choose} canDraw={canEdit} />
      {notice && (
        <p
          role="status"
          className="absolute bottom-24 left-1/2 z-10 -translate-x-1/2 rounded-xl border bg-card px-3.5 py-2 text-card-foreground"
        >
          {notice}
        </p>
      )}
      {size && (
        <ZoomPanel
          zoom={current.z}
          onStep={(direction) =>
            onView((v) => stepZoom(v, direction, { x: size.w / 2, y: size.h / 2 }))
          }
          onFit={() => setView(null)}
        />
      )}
      <SessionDialogs session={session} />
    </div>
  );
}

const DEFAULT_BOX = { rect: [360, 216], sphere: [240, 240], free: [360, 216] } as const;

/** The default size of a shape, centred on a point of the page. */
function defaultBox(
  type: DrawnType | "free",
  middle: { x: number; y: number },
  snapOn: boolean,
): Box {
  const [w, h] = DEFAULT_BOX[type];
  return { x: snap(middle.x - w / 2, snapOn), y: snap(middle.y - h / 2, snapOn), w, h };
}

import type { Frame, Item, Page, SiteDocument } from "@site-builder/schema";
import { snap } from "@site-builder/canvas";
import type { Shape } from "@site-builder/schema";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MediaLibrary } from "../components/media-library";
import { SessionDialogs } from "../components/session-dialogs";
import { useEditor } from "../lib/editor-store";
import { can } from "../lib/permissions";
import type { EditorSession } from "../lib/use-editor-session";
import { Board, type Device, type ItemDrop, type ShapeActions } from "./board";
import type { ItemActions } from "./item-bar";
import {
  addItem,
  looseShape,
  moveItemTo,
  newItem,
  pageBox,
  putItem,
  removeItem,
  rescale,
  SLOT_KINDS,
  type ItemKind,
} from "./items";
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
import { useFileDrop } from "./use-file-drop";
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
  const selectItem = useEditor((s) => s.selectItem);
  const selectedId = useEditor((s) => s.selection.shapeId);
  const selectedItemId = useEditor((s) => s.selection.itemId);
  const selected = frame.shapes.find((shape) => shape.id === selectedId) ?? null;
  const selectedItem = selected?.items.find((item) => item.id === selectedItemId) ?? null;
  // The item whose file is being chosen in the library.
  // The text whose words are being edited in place. It ends when another item is picked.
  const [editing, setEditing] = useState<string | null>(null);
  if (editing !== null && editing !== selectedItemId) setEditing(null);
  const [choosing, setChoosing] = useState<{ shapeId: string; item: Item } | null>(null);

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
    (shape: Shape, group?: string) => {
      // A shape that was resized takes what is in it along.
      const before = frame.shapes.find((candidate) => candidate.id === shape.id);
      const next = before ? rescale(before, shape) : shape;
      edit((draft) => putShape(draft, page.id, next), group);
    },
    [edit, frame.shapes, page.id],
  );
  const changeItem = useCallback(
    (shapeId: string, item: Item, group?: string) =>
      edit((draft) => putItem(draft, page.id, shapeId, item), group),
    [edit, page.id],
  );
  const deleteItem = useCallback(
    (shapeId: string, itemId: string) =>
      edit((draft) => removeItem(draft, page.id, shapeId, itemId)),
    [edit, page.id],
  );
  const dropItem = useCallback(
    (
      shapeId: string,
      itemId: string,
      to: ItemDrop,
      box: { x: number; y: number; w: number; h: number },
    ) => {
      let landed: string | null = null;
      edit((draft) => {
        landed = moveItemTo(draft, page.id, { shapeId, itemId }, to, box);
      });
      if (landed) selectItem(landed, itemId);
    },
    [edit, page.id, selectItem],
  );
  const editText = useCallback(
    (shapeId: string, itemId: string) => {
      if (!canEdit) return;
      selectItem(shapeId, itemId);
      setEditing(itemId);
    },
    [canEdit, selectItem],
  );
  const commitText = useCallback(
    (shapeId: string, item: Item, text: string) => {
      if (item.type === "text") changeItem(shapeId, { ...item, text });
    },
    [changeItem],
  );
  /** A row of the list: the first press picks a text, the next one starts editing its words. */
  const pickItem = useCallback(
    (shapeId: string, itemId: string) => {
      const again = shapeId === selectedId && itemId === selectedItemId;
      const item = frame.shapes
        .find((candidate) => candidate.id === shapeId)
        ?.items.find((candidate) => candidate.id === itemId);
      if (again && item?.type === "text") return editText(shapeId, itemId);
      selectItem(shapeId, itemId);
    },
    [editText, frame.shapes, selectItem, selectedId, selectedItemId],
  );
  const placed = useCallback(
    (shapeId: string, itemId: string) => selectItem(shapeId, itemId),
    [selectItem],
  );
  const { drop: dropFiles } = useFileDrop({
    pageId: page.id,
    snapOn,
    onPlaced: placed,
    onFail: setNotice,
  });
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
    item: selectedItem,
    snapOn,
    enabled: canEdit && device === "desktop",
    onChange: change,
    onItemChange: (shape, item, group) => changeItem(shape.id, item, group),
    onDelete: remove,
    onItemDelete: (shape, item) => deleteItem(shape.id, item.id),
    onEdit: (shape, item) => editText(shape.id, item.id),
    onClear: () => selectShape(selectedItemId ? selectedId : null),
  });
  /** Puts a new, empty item in the selected shape, or on the page when nothing is selected. */
  const addTo = (kind: ItemKind) => {
    if (!canEdit) return;
    if (device !== "desktop") return setNotice("Switch to the desktop size to add");
    if (selected) {
      const item = newItem(kind, selected, undefined, snapOn);
      edit((draft) => addItem(draft, page.id, selected.id, item));
      return selectItem(selected.id, item.id);
    }
    const middle = toPage(current, { x: (size?.w ?? 0) / 2, y: (size?.h ?? 0) / 2 });
    const area = {
      ...newShape(frame, "rect", {
        x: snap(middle.x - 168, snapOn),
        y: snap(middle.y - 156, snapOn),
        w: 336,
        h: 312,
      }),
    };
    const item = newItem(kind, area, middle, snapOn);
    const loose = looseShape(frame, item, pageBox(area, item));
    edit((draft) => addShape(draft, page.id, loose));
    selectItem(loose.id, item.id);
  };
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
    onAdd: addTo,
    onFill: (fill, group) =>
      selected && change({ ...selected, fill }, group && `shape:${selected.id}:${group}`),
  };
  const itemActions: ItemActions = {
    onChange: (item, group) => selected && changeItem(selected.id, item, group),
    onDelete: () => selected && selectedItem && deleteItem(selected.id, selectedItem.id),
    onChoose: () =>
      selected && selectedItem && setChoosing({ shapeId: selected.id, item: selectedItem }),
    canMedia: can(role, "media"),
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
        selectedItemId={selectedItemId}
        editing={editing}
        snapOn={snapOn}
        actions={actions}
        itemActions={itemActions}
        onSelect={selectShape}
        onSelectItem={selectItem}
        onChange={change}
        onItemChange={changeItem}
        onItemDrop={dropItem}
        onItemDelete={deleteItem}
        onEditText={editText}
        onTextCommit={commitText}
        onEndEdit={() => setEditing(null)}
        onDropFiles={(files, at) => void dropFiles(files, at)}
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
        selectedItemId={selectedItemId}
        readOnly={!canEdit}
        onSelectPage={selectPage}
        onSelectShape={selectShape}
        onSelectItem={pickItem}
        onTogglePin={togglePin}
        onReorder={(from, to) => edit((draft) => reorderShape(draft, page.id, from, to))}
      />
      <Toolbar tool={activeTool} onTool={choose} onAdd={addTo} canDraw={canEdit} />
      {choosing && (
        <MediaLibrary
          open
          onOpenChange={(open) => !open && setChoosing(null)}
          kind={SLOT_KINDS[choosing.item.type]}
          selected={"assetId" in choosing.item ? (choosing.item.assetId ?? undefined) : undefined}
          onPick={(assetId) => {
            const { shapeId, item } = choosing;
            if (item.type === "object") changeItem(shapeId, { ...item, assetId });
            else if ("assetId" in item) changeItem(shapeId, { ...item, assetId });
          }}
        />
      )}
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

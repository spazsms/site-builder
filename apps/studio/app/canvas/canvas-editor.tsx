import type { Action, Frame, Item, Modal, Page, SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import {
  GRID,
  shapeSizes,
  snap,
  TEMPLATES,
  templateShapes,
  type SizeTemplate,
  type TemplateId,
} from "@site-builder/canvas";
import type { Shape } from "@site-builder/schema";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MediaLibrary } from "../components/media-library";
import { addAsset, newAssetId } from "../lib/assets";
import { SessionDialogs } from "../components/session-dialogs";
import { useEditor } from "../lib/editor-store";
import { PREVIEW_ORIGIN } from "../lib/preview-config";
import { provider } from "../lib/data";
import { can } from "../lib/permissions";
import type { EditorSession } from "../lib/use-editor-session";
import { Board, type Device, type ItemDrop, type ShapeActions } from "./board";
import type { ItemActions } from "./item-bar";
import {
  addFieldFor,
  stepItem,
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
import { ConnectDialog } from "./connect-dialog";
import { FillLayer } from "./fill-layer";
import {
  addCanvasPage,
  addModal,
  defaultName,
  editPage,
  frameOf,
  freePath,
  itemName,
  newCanvasPageId,
  newModalId,
  openedBy,
  removeCanvasPage,
  removeModal,
  renameModal,
  resizeFrame,
} from "./frames";
import { isClickable, type ActionContext, type Clickable } from "./action-panel";
import { NewPageDialog, type NewPage } from "./new-page-dialog";
import { PageSettingsDialog, type SettingsActions } from "./page-settings-dialog";
import { PagesPanel, pageLabel } from "./pages-panel";
import { SiteMenu, type MenuItem } from "./site-menu";
import { useStudioTheme } from "./studio-theme";
import { SizeStrip } from "./size-strip";
import { ThemePanel } from "./theme-panel";
import { TemplateLibrary } from "./template-library";
import { Toolbar } from "./toolbar";
import { CanvasPreview } from "./canvas-preview";
import { TopControls } from "./top-controls";
import {
  addShape,
  newShapeId,
  newShape,
  putShape,
  templateBox,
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
import { useStill } from "./use-still";
import { fitView, stepZoom, toPage, type View } from "./view";
import { ZoomPanel } from "./zoom-panel";

type ObjectItem = Extract<Item, { type: "object" }>;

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
  modal,
}: {
  session: EditorSession;
  doc: SiteDocument;
  /** The open page: the page behind the modal, when one is open. */
  page: Page;
  /** The open modal, which is then what is edited. */
  modal?: Modal;
}) {
  const { role, canEdit, canUndo, canRedo, undo, redo } = session;
  // The frame being edited, and the id that every edit of its shapes and items takes.
  const frame: Frame = modal ? modal.frame : page.canvas!;
  const frameId = modal ? modal.id : page.id;
  const [theme, flipTheme] = useStudioTheme();
  const [tool, setTool] = useState<Tool>("select");
  const [chosenDevice, setDevice] = useState<Device>("desktop");
  // A modal has one size: it is drawn and edited at its own width.
  const device: Device = modal ? "desktop" : chosenDevice;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [snapOn, setSnapOn] = useState(true);
  // The size template chosen under a shape tool: the shape tool is armed with it.
  const [templateName, setTemplateName] = useState<string | null>(null);
  // Why the last thing did nothing; clears itself.
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2600);
    return () => clearTimeout(timer);
  }, [notice]);
  const edit = useEditor((s) => s.edit);
  const selectPage = useEditor((s) => s.selectPage);
  const selectModal = useEditor((s) => s.selectModal);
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
  const [dialog, setDialog] = useState<"new" | "settings" | null>(null);
  const [themeOpen, setThemeOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  // The item that the Connect dialog is choosing a modal or page for, by id so it is read fresh.
  const [connecting, setConnecting] = useState<{
    shapeId: string;
    itemId: string;
    kind: "modal" | "page";
  } | null>(null);
  const [choosing, setChoosing] = useState<{
    shapeId: string;
    item: Item;
    /** Set when it is a panel's picture that is being chosen. */
    panelId?: string;
  } | null>(null);

  // Until the person moves or zooms, the page is the fitted one; the zoom button fits it again.
  const fitted = useMemo(
    () => (size ? fitView(size, frame.w, modal ? { h: frame.h, max: 1 } : undefined) : UNFITTED),
    [size, frame.w, frame.h, modal],
  );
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
      edit((draft) => putShape(draft, frameId, next), group);
    },
    [edit, frame.shapes, frameId],
  );
  const changeItem = useCallback(
    (shapeId: string, item: Item, group?: string) =>
      edit((draft) => putItem(draft, frameId, shapeId, item), group),
    [edit, frameId],
  );
  const deleteItem = useCallback(
    (shapeId: string, itemId: string) =>
      edit((draft) => removeItem(draft, frameId, shapeId, itemId)),
    [edit, frameId],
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
        landed = moveItemTo(draft, frameId, { shapeId, itemId }, to, box);
      });
      if (landed) selectItem(landed, itemId);
    },
    [edit, frameId, selectItem],
  );
  const editText = useCallback(
    (shapeId: string, itemId: string) => {
      if (!canEdit) return;
      selectItem(shapeId, itemId);
      setEditing(itemId);
    },
    [canEdit, selectItem, setEditing],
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
    pageId: frameId,
    snapOn,
    onPlaced: placed,
    onFail: setNotice,
  });
  const takeStill = useStill();
  /** A model chosen for an object gets its still picture, joined to the same undo step. */
  const chooseModel = async (shapeId: string, item: ObjectItem, assetId: string) => {
    const group = `place:${item.id}:${assetId}`;
    changeItem(shapeId, { ...item, assetId, posterId: null }, group);
    await addStill(frameId, shapeId, item.id, assetId, group);
  };
  /** Takes the still picture of a placed model, as part of the undo step `group`. */
  const addStill = async (
    inFrame: string,
    shapeId: string,
    itemId: string,
    assetId: string,
    group: string,
  ) => {
    const url = doc.assets[assetId]?.url;
    // The same address the board draws it from.
    const still = url ? await takeStill(url) : undefined;
    if (!still) return;
    edit(
      (draft) => {
        // The item may have been moved on, or its file changed again, while the picture was taken.
        const now = frameOf(draft, inFrame)
          ?.shapes.find((shape) => shape.id === shapeId)
          ?.items.find((candidate) => candidate.id === itemId);
        if (now?.type !== "object" || now.assetId !== assetId) return;
        const posterId = newAssetId();
        addAsset(draft, posterId, still);
        now.posterId = posterId;
      },
      group,
      "media",
    );
  };
  const remove = useCallback(
    (shape: Shape) => edit((draft) => removeShape(draft, frameId, shape.id)),
    [edit, frameId],
  );
  const draw = (type: DrawnType | "free", box: Box, points: [number, number][]) => {
    const added = newShape(frame, type, box, points);
    edit((draft) => addShape(draft, frameId, added));
    selectShape(added.id);
    setTool("select");
    setTemplateName(null);
  };
  const openTemplates = () => {
    if (modal) return setNotice("Templates are for standalone pages");
    setTool("select");
    selectShape(null);
    setLibraryOpen(true);
  };
  /** The template's shapes take the place of the page's, as one undo step. */
  const applyTemplate = (id: TemplateId) => {
    const shapes = templateShapes(id, frame.w, newShapeId);
    edit((draft) => {
      frameOf(draft, frameId)!.shapes = shapes;
    });
    setLibraryOpen(false);
    const { name } = TEMPLATES.find((t) => t.id === id)!;
    setNotice(`${name} is on the page. Select any shape to change it.`);
  };
  const choose = (next: Tool, keyboard: boolean) => {
    if (keyboard && isShapeTool(next) && canEdit) {
      // Enter or Space on a shape tool draws its default size in the middle of what is in view.
      if (device !== "desktop") return setNotice("Switch to the desktop size to draw");
      const box = defaultBox(next, middleOfView(), snapOn);
      return draw(next, box, next === "free" ? blob() : []);
    }
    if (isShapeTool(next) && device !== "desktop")
      return setNotice("Switch to the desktop size to draw");
    setTool(next);
    setTemplateName(null);
  };
  const middleOfView = () => toPage(current, { x: (size?.w ?? 0) / 2, y: (size?.h ?? 0) / 2 });
  // The templates of the shape tool that is on, and the one chosen: it is drawn at the pointer.
  const templates =
    canEdit && device === "desktop" && (activeTool === "rect" || activeTool === "sphere")
      ? shapeSizes(frame, !!modal, activeTool)
      : [];
  const armed = templates.find((q) => q.name === templateName) ?? null;
  const pickTemplate = (picked: SizeTemplate | null, keyboard: boolean) => {
    if (picked && keyboard && (activeTool === "rect" || activeTool === "sphere")) {
      // A key cannot click on the page: the shape goes to the middle of what is in view.
      return draw(activeTool, templateBox(frame, !!modal, middleOfView(), picked, snapOn), []);
    }
    setTemplateName(picked && picked.name !== templateName ? picked.name : null);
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
      edit((draft) => addItem(draft, frameId, selected.id, item));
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
    edit((draft) => addShape(draft, frameId, loose));
    selectItem(loose.id, item.id);
  };
  const togglePin = useCallback(
    (id: string) => {
      const shape = frame.shapes.find((candidate) => candidate.id === id);
      if (shape) edit((draft) => setPinned(draft, frameId, id, !shape.pinned));
    },
    [edit, frame.shapes, frameId],
  );
  const actions: ShapeActions = {
    snapOn,
    onSnap: () => setSnapOn((on) => !on),
    onPin: () =>
      selected && edit((draft) => setPinned(draft, frameId, selected.id, !selected.pinned)),
    onDelete: () => selected && remove(selected),
    onAdd: addTo,
    onStep: (step) => {
      if (!selected) return;
      const from = frame.shapes.findIndex((shape) => shape.id === selected.id);
      edit((draft) => reorderShape(draft, frameId, from, from + step));
    },
    onFill: (fill, group) =>
      selected && change({ ...selected, fill }, group && `shape:${selected.id}:${group}`),
    size:
      selected &&
      (selected.type === "rect" || selected.type === "sphere" || selected.type === "free")
        ? {
            list: shapeSizes(frame, !!modal, selected.type),
            now: selected,
            // The shape keeps its place unless it would stick out of the right margin.
            onPick: (q) =>
              change({
                ...selected,
                w: q.w,
                h: q.h,
                x: Math.max(0, Math.min(selected.x, snap(frame.w - GRID - q.w, true))),
              }),
          }
        : undefined,
  };
  const connect = (kind: "modal" | "page") => {
    if (selected && selectedItem && isClickable(selectedItem)) {
      setConnecting({ shapeId: selected.id, itemId: selectedItem.id, kind });
    }
  };
  const actionContext: ActionContext = {
    doc,
    frame,
    inModal: !!modal,
    openPageId: page.id,
    onConnect: connect,
    onAddField: () => {
      if (selected && selectedItem) {
        edit((draft) => addFieldFor(draft, frameId, selected.id, selectedItem.id));
      }
    },
    onGo: (action: Action) => {
      if (action.type === "modal") selectModal(action.modalId);
      else if (action.type === "page") selectPage(action.pageId);
    },
  };
  const itemActions: ItemActions = {
    context: actionContext,
    onChange: (item, group) => selected && changeItem(selected.id, item, group),
    onDelete: () => selected && selectedItem && deleteItem(selected.id, selectedItem.id),
    onChoose: (panelId) =>
      selected &&
      selectedItem &&
      setChoosing({ shapeId: selected.id, item: selectedItem, panelId }),
    canMedia: can(role, "media"),
    onStep: (step) => {
      if (selected && selectedItem) {
        edit((draft) => stepItem(draft, frameId, selected.id, selectedItem.id, step));
      }
    },
  };

  const createPage = ({ kind, name, size }: NewPage) => {
    const label = name || defaultName(doc, kind);
    if (kind === "modal") {
      const id = newModalId();
      edit(
        (draft) => addModal(draft, { id, name: label, size: size ?? undefined }),
        undefined,
        "structure",
      );
      selectModal(id);
      setNotice(`${label} is ready. Connect a button or link to open it.`);
    } else {
      const id = newCanvasPageId();
      const path = freePath(doc, label);
      edit(
        (draft) => addCanvasPage(draft, { id, name: label, path, size: size ?? undefined }),
        undefined,
        "structure",
      );
      selectPage(id);
      setNotice(`${label} is ready`);
    }
    setDialog(null);
  };
  const settings: SettingsActions = {
    rename: (name) =>
      edit(
        (draft) =>
          modal ? renameModal(draft, modal.id, name) : editPage(draft, page.id, { name }),
        `frame:${frameId}:name`,
        "structure",
      ),
    setPath: (path) =>
      edit((draft) => editPage(draft, page.id, { path }), `frame:${frameId}:path`, "structure"),
    setDescription: (description) =>
      edit(
        (draft) => editPage(draft, page.id, { description }),
        `frame:${frameId}:description`,
        "structure",
      ),
    resize: (size) => {
      const result = { off: 0 };
      edit(
        (draft) => void (result.off = resizeFrame(draft, frameId, size)),
        undefined,
        "structure",
      );
      if (result.off) {
        setNotice(
          result.off === 1
            ? "1 shape is now off the page and stays a draft"
            : `${result.off} shapes are now off the page and stay drafts`,
        );
      }
    },
    remove: () => {
      const name = modal ? modal.name || "The modal" : pageLabel(page.path);
      edit(
        (draft) => (modal ? removeModal(draft, modal.id) : removeCanvasPage(draft, page.id)),
        undefined,
        "structure",
      );
      setDialog(null);
      setNotice(`${name} is deleted`);
    },
  };
  const connectedItem = connecting
    ? frame.shapes
        .find((candidate) => candidate.id === connecting.shapeId)
        ?.items.find((candidate) => candidate.id === connecting.itemId)
    : undefined;
  const connectTo = (
    clickable: Clickable,
    kind: "modal" | "page",
    targetId: string,
  ): Clickable => ({
    ...clickable,
    action:
      kind === "modal" ? { type: "modal", modalId: targetId } : { type: "page", pageId: targetId },
  });
  const pickTarget = (targetId: string) => {
    if (connecting && connectedItem && isClickable(connectedItem)) {
      changeItem(connecting.shapeId, connectTo(connectedItem, connecting.kind, targetId));
    }
    setConnecting(null);
  };
  /** Makes a modal or page, and connects the item to it, in one undo step. */
  const createTarget = () => {
    if (!connecting || !connectedItem || !isClickable(connectedItem)) return;
    const { kind, shapeId } = connecting;
    const id = kind === "modal" ? newModalId() : newCanvasPageId();
    const label = defaultName(doc, kind);
    edit(
      (draft) => {
        if (kind === "modal") addModal(draft, { id, name: label });
        else addCanvasPage(draft, { id, name: label, path: freePath(draft, label) });
        putItem(draft, frameId, shapeId, connectTo(connectedItem, kind, id));
      },
      undefined,
      "structure",
    );
    setConnecting(null);
    setNotice(
      `${label} is connected. Choose ${kind === "modal" ? "Edit modal" : "Open page"} to design it.`,
    );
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
        pageName={modal ? modal.name || "Untitled modal" : pageLabel(page.path)}
        note={modal ? openedBy(doc, modal.id) : undefined}
        modal={!!modal}
        frame={frame}
        view={current}
        ready={size !== null}
        onView={onView}
        onSize={setSize}
        tool={activeTool}
        device={device}
        showHint={canEdit && frame.shapes.length === 0 && !isShapeTool(activeTool)}
        armed={armed}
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
      {/* Only a backend that can answer has a prompt box: Supabase has none yet. */}
      {provider.fillShape && size && (
        <FillLayer
          doc={doc}
          frame={frame}
          frameId={frameId}
          selected={
            canEdit && device === "desktop" && activeTool === "select" && !selectedItem
              ? selected
              : null
          }
          view={current}
          size={size}
          onFilled={(inFrame, shape, group) => {
            for (const item of shape.items) {
              if (item.type === "object" && item.assetId && !item.posterId) {
                void addStill(inFrame, shape.id, item.id, item.assetId, group);
              }
            }
          }}
        />
      )}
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
        onTheme={() => setThemeOpen((open) => !open)}
        themeOpen={themeOpen}
        onPreview={() => setPreviewing(true)}
        onPublish={can(role, "publish") ? () => session.openDialog("publish") : undefined}
      />
      <CanvasPreview
        open={previewing}
        onOpenChange={setPreviewing}
        doc={doc}
        pageId={page.id}
        previewOrigin={PREVIEW_ORIGIN}
      />
      {themeOpen && (
        <ThemePanel
          theme={doc.theme}
          canChange={can(role, "site")}
          onChange={(next, group) =>
            edit(
              (draft) => {
                draft.theme = next;
              },
              group,
              "site",
            )
          }
        />
      )}
      {/* The pages panel is hidden on a narrow screen: a modal still needs a way back. */}
      {modal && (
        <Button
          variant="outline"
          className="absolute top-[124px] left-4 z-10 hidden max-[900px]:inline-flex"
          onClick={() => selectPage(page.id)}
        >
          Back to the page
        </Button>
      )}
      <PagesPanel
        doc={doc}
        pageId={page.id}
        modalId={modal?.id ?? null}
        frame={frame}
        selectedId={selectedId}
        selectedItemId={selectedItemId}
        readOnly={!canEdit}
        canStructure={session.canStructure}
        onSelectPage={selectPage}
        onSelectModal={selectModal}
        onAddPage={() => setDialog("new")}
        onSettings={() => setDialog("settings")}
        onSelectShape={selectShape}
        onSelectItem={pickItem}
        onTogglePin={togglePin}
        onReorder={(from, to) => edit((draft) => reorderShape(draft, frameId, from, to))}
      />
      {templates.length > 0 && (
        <SizeStrip list={templates} active={armed?.name ?? null} onPick={pickTemplate} />
      )}
      <Toolbar
        tool={activeTool}
        onTool={choose}
        onAdd={addTo}
        onTemplates={openTemplates}
        canDraw={canEdit}
      />
      {libraryOpen && canEdit && (
        <TemplateLibrary onPick={applyTemplate} onClose={() => setLibraryOpen(false)} />
      )}
      {choosing && (
        <MediaLibrary
          open
          onOpenChange={(open) => !open && setChoosing(null)}
          kind={choosing.panelId ? ["image", "gif"] : SLOT_KINDS[choosing.item.type]}
          selected={"assetId" in choosing.item ? (choosing.item.assetId ?? undefined) : undefined}
          onPick={(assetId) => {
            const { shapeId, item, panelId } = choosing;
            if (item.type === "track" || item.type === "stack") {
              const panels = item.panels.map((panel) =>
                panel.id === panelId ? { ...panel, assetId } : panel,
              );
              return changeItem(shapeId, { ...item, panels });
            }
            if (item.type === "object") void chooseModel(shapeId, item, assetId);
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
      {dialog === "new" && (
        <NewPageDialog
          hint={{ page: defaultName(doc, "page"), modal: defaultName(doc, "modal") }}
          onCreate={createPage}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "settings" && (
        <PageSettingsDialog
          doc={doc}
          page={page}
          modal={modal}
          actions={settings}
          onClose={() => setDialog(null)}
        />
      )}
      {connecting && connectedItem && isClickable(connectedItem) && (
        <ConnectDialog
          doc={doc}
          kind={connecting.kind}
          subject={itemName(connectedItem)}
          openPageId={page.id}
          current={
            connectedItem.action.type === "modal" && connecting.kind === "modal"
              ? connectedItem.action.modalId
              : connectedItem.action.type === "page" && connecting.kind === "page"
                ? connectedItem.action.pageId
                : null
          }
          onPick={pickTarget}
          onCreate={createTarget}
          onClose={() => setConnecting(null)}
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

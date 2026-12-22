import type { Frame, Page, SiteDocument } from "@site-builder/schema";
import { useCallback, useMemo, useState } from "react";
import { SessionDialogs } from "../components/session-dialogs";
import { useEditor } from "../lib/editor-store";
import { can } from "../lib/permissions";
import type { EditorSession } from "../lib/use-editor-session";
import { Board, type Device } from "./board";
import { PagesPanel, pageLabel } from "./pages-panel";
import { SiteMenu, type MenuItem } from "./site-menu";
import { useStudioTheme } from "./studio-theme";
import { Toolbar } from "./toolbar";
import { TopControls } from "./top-controls";
import type { Tool } from "./tools";
import { fitView, stepZoom, type View } from "./view";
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
  const edit = useEditor((s) => s.edit);
  const selectPage = useEditor((s) => s.selectPage);

  // Until the person moves or zooms, the page is the fitted one; the zoom button fits it again.
  const fitted = useMemo(() => (size ? fitView(size, frame.w) : UNFITTED), [size, frame.w]);
  const current = view ?? fitted;
  const onView = useCallback(
    (change: (view: View) => View) => setView((previous) => change(previous ?? fitted)),
    [fitted],
  );
  // A viewer has no drawing tools, so a tool left over from a role change must not stay on.
  const activeTool: Tool = canEdit || tool === "select" || tool === "pan" ? tool : "select";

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
      <PagesPanel doc={doc} pageId={page.id} frame={frame} onSelectPage={selectPage} />
      <Toolbar tool={activeTool} onTool={setTool} canDraw={canEdit} />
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

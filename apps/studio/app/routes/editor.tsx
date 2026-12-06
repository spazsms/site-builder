import { draftOptions, meOptions, useMe } from "@site-builder/sdk/react";
import { EditorLayout } from "../components/editor-layout";
import { PreviewPane } from "../components/preview-pane";
import { TopBar } from "../components/top-bar";
import { provider, queryClient, SITE_ID } from "../lib/data";
import { useCanRedo, useCanUndo, useEditor } from "../lib/editor-store";
import { PREVIEW_ORIGIN } from "../lib/preview-config";
import { useEditorShortcuts } from "../lib/use-editor-shortcuts";

// Warm the cache and open the document before the screen renders, so nothing flashes empty.
export async function clientLoader() {
  const [draft] = await Promise.all([
    queryClient.ensureQueryData(draftOptions(provider, SITE_ID)),
    queryClient.ensureQueryData(meOptions(provider)),
  ]);
  // Only when nothing is open: a re-run of this loader must not throw away unsaved edits.
  if (!useEditor.getState().doc) useEditor.getState().open(draft.doc);
  return null;
}

export default function Editor() {
  useEditorShortcuts();
  const me = useMe().data;
  const doc = useEditor((s) => s.doc);
  const sectionId = useEditor((s) => s.selection.sectionId);
  const selectSection = useEditor((s) => s.selectSection);
  const page = useEditor((s) => s.doc?.pages.find((p) => p.id === s.selection.pageId));
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  if (!doc || !page) return null;
  const pageName = page.path === "/" ? "Home" : page.path;
  return (
    <EditorLayout
      top={
        <TopBar
          siteName={doc.site.name}
          pageName={pageName}
          me={me ?? null}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={undo}
          onRedo={redo}
        />
      }
      centre={
        <PreviewPane
          doc={doc}
          title={`${doc.site.name} / ${pageName.replace(/^\//, "")} · draft`}
          sectionId={sectionId}
          onSelect={selectSection}
          previewOrigin={PREVIEW_ORIGIN}
        />
      }
    />
  );
}

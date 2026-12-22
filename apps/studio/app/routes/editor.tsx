import { lazy, Suspense } from "react";
import { redirect } from "react-router";
import { draftOptions, meOptions } from "@site-builder/sdk/react";
import { SectionEditor } from "../components/section-editor";
import { queryClient, provider, SITE_ID } from "../lib/data";
import { openFor } from "../lib/session";
import { useEditorSession } from "../lib/use-editor-session";

// The canvas editor is its own chunk: a section page never downloads it.
const CanvasEditor = lazy(() => import("../canvas/canvas-editor"));

// Warm the cache and open the document before the screen renders, so nothing flashes empty.
export async function clientLoader() {
  // Signed out (or not a member): the draft would only answer 401 or 403.
  const me = await queryClient.ensureQueryData(meOptions(provider));
  if (!me) return redirect("/sign-in");
  const draft = await queryClient.ensureQueryData(draftOptions(provider, SITE_ID));
  // Only when nothing is open: a re-run of this loader must not throw away unsaved edits.
  openFor(me.user.id, draft.doc);
  return null;
}

export default function Editor() {
  const session = useEditorSession();
  const { doc, page, modal } = session;
  if (!doc || !page) return null;
  if (modal || page.canvas) {
    return (
      <Suspense fallback={<p className="p-6 text-muted-foreground">Loading the canvas editor…</p>}>
        <CanvasEditor session={session} doc={doc} page={page} modal={modal} />
      </Suspense>
    );
  }
  return <SectionEditor session={session} doc={doc} page={page} />;
}

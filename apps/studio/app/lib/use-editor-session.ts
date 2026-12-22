import { useMe } from "@site-builder/sdk/react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { BadgeStatus } from "../components/save-badge";
import { auth, SITE_ID } from "./data";
import { useCanRedo, useCanUndo, useEditor } from "./editor-store";
import { can } from "./permissions";
import { signOut } from "./session";
import { useAutosave } from "./use-autosave";
import { useEditorShortcuts } from "./use-editor-shortcuts";

export type DialogName = "media" | "members" | "publish" | "history" | "submissions";

/**
 * What every editor of a page shares, whatever the kind of page: shortcuts, autosave and its
 * conflict, the signed-in role, undo and redo, sign-out and which dialog is open. The section
 * editor and the canvas editor each draw their own screen on top of it.
 */
export function useEditorSession() {
  useEditorShortcuts();
  const navigate = useNavigate();
  const autosave = useAutosave(SITE_ID);
  const [dialog, setDialog] = useState<DialogName | null>(null);
  // The document as last published from here: while it is still open unedited, the badge says so.
  const [publishedDoc, setPublishedDoc] = useState<unknown>(null);
  const me = useMe().data ?? null;
  const role = me?.role ?? null;
  // The store refuses edits the role may not make; the screens only disable what would be refused.
  const setRole = useEditor((s) => s.setRole);
  useEffect(() => setRole(role), [role, setRole]);
  const doc = useEditor((s) => s.doc);
  const page = useEditor((s) => s.doc?.pages.find((p) => p.id === s.selection.pageId));
  const modal = useEditor((s) => s.doc?.modals.find((m) => m.id === s.selection.modalId));
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const saveStatus: BadgeStatus =
    autosave.status === "saved" && doc === publishedDoc ? "published" : autosave.status;

  return {
    siteId: SITE_ID,
    doc,
    page,
    /** The open modal, which is edited in place of its page. */
    modal,
    me,
    role,
    canEdit: can(role, "edit"),
    canStructure: can(role, "structure"),
    autosave,
    saveStatus,
    undo,
    redo,
    canUndo,
    canRedo,
    dialog,
    openDialog: (name: DialogName) => setDialog(name),
    closeDialog: () => setDialog(null),
    publishedDoc,
    setPublishedDoc,
    /** Absent when the backend has no sessions. */
    onSignOut: auth
      ? async () => {
          const lose = autosave.status !== "saved";
          if (lose && !window.confirm("Sign out and lose your unsaved changes?")) return;
          // Leave first: signed out, the editor's queries would refetch, see no user and
          // report the session as ended.
          await navigate("/sign-in");
          await signOut();
        }
      : undefined,
  };
}

export type EditorSession = ReturnType<typeof useEditorSession>;

import { useEditor } from "../lib/editor-store";
import { formIdsOf } from "../lib/forms";
import { can } from "../lib/permissions";
import type { DialogName, EditorSession } from "../lib/use-editor-session";
import { ConflictDialog } from "./conflict-dialog";
import { HistoryPanel } from "./history-panel";
import { MediaLibrary } from "./media-library";
import { MembersPanel } from "./members-panel";
import { PublishDialog } from "./publish-dialog";
import { SubmissionsPanel } from "./submissions-panel";

/** The dialogs that every editor opens the same way: media, members, submissions, publish, history, conflict. */
export function SessionDialogs({ session }: { session: EditorSession }) {
  const { siteId, doc, me, role, autosave, dialog, openDialog, closeDialog } = session;
  const bind = (name: DialogName) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => (open ? openDialog(name) : closeDialog()),
  });
  return (
    <>
      <MediaLibrary {...bind("media")} />
      {me && can(role, "members") && <MembersPanel {...bind("members")} siteId={siteId} me={me} />}
      {can(role, "submissions") && (
        <SubmissionsPanel
          {...bind("submissions")}
          siteId={siteId}
          forms={doc ? formIdsOf(doc) : []}
        />
      )}
      {can(role, "publish") && (
        <PublishDialog
          {...bind("publish")}
          siteId={siteId}
          flush={autosave.flush}
          onPublished={() => session.setPublishedDoc(useEditor.getState().doc)}
        />
      )}
      <HistoryPanel
        {...bind("history")}
        siteId={siteId}
        canRollback={can(role, "publish")}
        unsaved={autosave.status !== "saved"}
        onRolledBack={(rolledBack) => {
          // Open the new draft at once: autosave would otherwise save the old edits over it.
          useEditor.getState().open(rolledBack);
          session.setPublishedDoc(rolledBack);
          closeDialog();
        }}
      />
      <ConflictDialog
        open={autosave.status === "conflict"}
        busy={autosave.resolving}
        failed={autosave.resolveFailed}
        onReload={() => void autosave.reload()}
        onKeepMine={() => void autosave.keepMine()}
      />
    </>
  );
}

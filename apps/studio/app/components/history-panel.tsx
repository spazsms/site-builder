import type { SiteDocument } from "@site-builder/schema";
import type { Version } from "@site-builder/sdk";
import {
  draftOptions,
  useRollback,
  useSiteDataProvider,
  useVersions,
} from "@site-builder/sdk/react";
import { Badge } from "@site-builder/ui/components/badge";
import { Button } from "@site-builder/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { describeError } from "../lib/errors";

const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const dateOf = (version: Version) => when.format(new Date(version.createdAt));

/**
 * Published versions, newest first; the newest is live (publish and rollback both add one).
 * Owners and admins can roll back to an older one, which replaces the draft too.
 */
export function HistoryPanel({
  open,
  onOpenChange,
  siteId,
  canRollback,
  unsaved,
  onRolledBack,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteId: string;
  canRollback: boolean;
  /** The open draft has edits not yet saved: a rollback replaces them. */
  unsaved: boolean;
  /** The new draft after a rollback, for the editor to open. */
  onRolledBack: (doc: SiteDocument) => void;
}) {
  const versions = useVersions(siteId, open);
  const rollback = useRollback(siteId);
  const client = useQueryClient();
  const draftKey = draftOptions(useSiteDataProvider(), siteId).queryKey;
  const [target, setTarget] = useState<Version | null>(null);

  const confirm = (version: Version) =>
    rollback.mutate(version.id, {
      onSuccess: () => {
        // useRollback has put the new draft in the cache.
        const draft = client.getQueryData(draftKey);
        if (draft) onRolledBack(draft.doc);
        setTarget(null);
      },
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>History</DialogTitle>
          <DialogDescription>Every publish and rollback, newest first.</DialogDescription>
        </DialogHeader>
        {versions.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {describeError(versions.error)}
          </p>
        ) : !versions.data ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading versions…
          </p>
        ) : versions.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing has been published yet.</p>
        ) : (
          <ol className="grid max-h-96 gap-2 overflow-y-auto" aria-label="Versions">
            {versions.data.map((version, index) => (
              <li
                key={version.id}
                className="flex items-center gap-3 rounded-lg border p-3 text-sm"
              >
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate font-medium">
                    {version.note || <span className="text-muted-foreground">No note</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {version.createdBy.name} ·{" "}
                    <time dateTime={version.createdAt}>{dateOf(version)}</time>
                  </span>
                </div>
                {index === 0 ? (
                  <Badge variant="secondary">Live</Badge>
                ) : (
                  canRollback && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Roll back to the version of ${dateOf(version)}`}
                      onClick={() => {
                        rollback.reset();
                        setTarget(version);
                      }}
                    >
                      Roll back
                    </Button>
                  )
                )}
              </li>
            ))}
          </ol>
        )}
        <Dialog open={!!target} onOpenChange={(next) => !next && setTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Roll back?</DialogTitle>
              <DialogDescription>
                The live site and the draft both go back to the version of{" "}
                {target && dateOf(target)}
                {target?.note && ` (“${target.note}”)`}. The current version stays in the history.
              </DialogDescription>
            </DialogHeader>
            {unsaved && (
              <p role="alert" className="text-sm font-medium text-destructive">
                The draft has edits that are not saved yet. Rolling back throws them away.
              </p>
            )}
            {rollback.isError && (
              <p role="alert" className="text-sm text-destructive">
                {describeError(rollback.error)}
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={rollback.isPending}
                onClick={() => target && confirm(target)}
              >
                {rollback.isPending ? "Rolling back…" : "Roll back"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

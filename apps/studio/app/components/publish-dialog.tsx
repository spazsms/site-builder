import { blockLabels } from "@site-builder/blocks";
import { diffSites } from "@site-builder/schema";
import type { SectionRef, SiteDiff } from "@site-builder/schema";
import { useDraft, usePublish, usePublished } from "@site-builder/sdk/react";
import { Button } from "@site-builder/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { describeError } from "../lib/errors";
import type { FlushResult } from "../lib/use-autosave";

const names = (sections: SectionRef[]) =>
  sections.map((s) => blockLabels[s.type] ?? s.type).join(", ");
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** One line per change, grouped by page, in words an editor uses. */
export function describeDiff(diff: SiteDiff): { page?: string; lines: string[] }[] {
  const site: string[] = [];
  if (diff.site) site.push("Site name or language");
  if (diff.theme) site.push("Theme");
  const media = (
    [
      ["added", diff.assets.added],
      ["changed", diff.assets.changed],
      ["removed", diff.assets.removed],
    ] as const
  )
    .filter(([, ids]) => ids.length > 0)
    .map(([what, ids]) => `${plural(ids.length, "media file")} ${what}`);
  const pages = [
    ...diff.pages.added.map((p) => `Page ${p.path} added`),
    ...diff.pages.removed.map((p) => `Page ${p.path} removed`),
    ...diff.pages.moved.map((p) => `Page ${p.path} moved in the page order`),
  ];
  const groups: { page?: string; lines: string[] }[] = [{ lines: [...site, ...pages, ...media] }];
  for (const page of diff.pages.changed) {
    const { added, removed, changed, moved } = page.sections;
    const lines = [
      page.oldPath && `Path changed from ${page.oldPath}`,
      page.seo && "SEO title or description",
      changed.length > 0 && `Changed: ${names(changed)}`,
      added.length > 0 && `Added: ${names(added)}`,
      removed.length > 0 && `Removed: ${names(removed)}`,
      moved.length > 0 && `Moved: ${names(moved)}`,
    ].filter((line): line is string => !!line);
    groups.push({ page: page.path === "/" ? "Home" : page.path, lines });
  }
  return groups.filter((group) => group.lines.length > 0);
}

/**
 * Publishes the saved draft. Opening it saves pending edits first (a conflict closes it and the
 * conflict dialog takes over), then shows what goes live compared with the published site.
 */
export function PublishDialog({
  open,
  onOpenChange,
  siteId,
  flush,
  onPublished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteId: string;
  flush: () => Promise<FlushResult>;
  onPublished: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Publish</DialogTitle>
          <DialogDescription>
            Make the saved draft the live site. You can roll back from History.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so each opening saves and compares afresh. */}
        <PublishBody
          siteId={siteId}
          flush={flush}
          onClose={() => onOpenChange(false)}
          onPublished={onPublished}
        />
      </DialogContent>
    </Dialog>
  );
}

function PublishBody({
  siteId,
  flush,
  onClose,
  onPublished,
}: {
  siteId: string;
  flush: () => Promise<FlushResult>;
  onClose: () => void;
  onPublished: () => void;
}) {
  const [saved, setSaved] = useState<FlushResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onSaved = useEffectEvent((result: FlushResult) => {
    if (result === "conflict") onClose();
    else setSaved(result);
  });
  useEffect(() => {
    let live = true;
    void flush().then((result) => live && onSaved(result));
    return () => {
      live = false;
    };
  }, [flush, attempt]);
  const draft = useDraft(siteId).data;
  const published = usePublished(siteId);
  const publish = usePublish(siteId);
  const [note, setNote] = useState("");
  const noteId = useId();

  if (saved === "error") {
    return (
      <>
        <p role="alert" className="text-sm text-destructive">
          Your latest edits could not be saved, so they cannot be published yet. Check your
          connection and try again.
        </p>
        <DialogFooter>
          <Button
            onClick={() => {
              setSaved(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </DialogFooter>
      </>
    );
  }
  if (published.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {describeError(published.error)}
      </p>
    );
  }
  if (saved === null || !draft || !published.data) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {saved === null ? "Saving your latest edits…" : "Comparing with the live site…"}
      </p>
    );
  }

  const diff = diffSites(published.data, draft.doc);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        publish.mutate(note.trim() || undefined, {
          onSuccess: () => {
            onPublished();
            onClose();
          },
        });
      }}
    >
      {diff.empty ? (
        <p role="status" className="text-sm text-muted-foreground">
          Nothing to publish: the draft is the same as the live site.
        </p>
      ) : (
        <section aria-labelledby={`${noteId}-changes`} className="grid gap-2 text-sm">
          <h3 id={`${noteId}-changes`} className="font-medium">
            Changes going live
          </h3>
          <ul className="grid max-h-64 gap-2 overflow-y-auto">
            {describeDiff(diff).map((group) => (
              <li key={group.page ?? ""}>
                {group.page && <span className="font-medium">Page {group.page}</span>}
                <ul className={group.page ? "ml-4 list-disc" : "list-disc pl-4"}>
                  {group.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor={noteId}>Note (optional)</Label>
        <Input
          id={noteId}
          value={note}
          maxLength={500}
          placeholder="What changed, for the version history"
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      {publish.isError && (
        <p role="alert" className="text-sm text-destructive">
          {describeError(publish.error)}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={diff.empty || publish.isPending}>
          {publish.isPending ? "Publishing…" : "Publish"}
        </Button>
      </DialogFooter>
    </form>
  );
}

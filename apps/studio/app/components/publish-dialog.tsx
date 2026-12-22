import { blockLabels } from "@site-builder/blocks";
import { diffSites } from "@site-builder/schema";
import type { FrameChange, SectionRef, ShapeRef, SiteDiff } from "@site-builder/schema";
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
import { publishChecks, type PublishChecks } from "../lib/publish-checks";
import type { FlushResult } from "../lib/use-autosave";

const names = (parts: (SectionRef | ShapeRef)[]) =>
  parts
    .map((part) =>
      "type" in part ? (blockLabels[part.type] ?? part.type) : part.name || "Unnamed shape",
    )
    .join(", ");
const modalName = (name: string) => `Modal ${name || "without a name"}`;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function partLines(parts: FrameChange["shapes"] | SiteDiff["pages"]["changed"][0]["sections"]) {
  const { added, removed, changed, moved } = parts;
  return [
    changed.length > 0 && `Changed: ${names(changed)}`,
    added.length > 0 && `Added: ${names(added)}`,
    removed.length > 0 && `Removed: ${names(removed)}`,
    moved.length > 0 && `Moved: ${names(moved)}`,
  ];
}
const isLine = (line: string | false | undefined): line is string => !!line;

/** One line per change, grouped by page and modal, in words an editor uses. */
export function describeDiff(diff: SiteDiff): { title?: string; lines: string[] }[] {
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
  const modals = [
    ...diff.modals.added.map((m) => `${modalName(m.name)} added`),
    ...diff.modals.removed.map((m) => `${modalName(m.name)} removed`),
  ];
  const groups: { title?: string; lines: string[] }[] = [
    { lines: [...site, ...pages, ...modals, ...media] },
  ];
  for (const page of diff.pages.changed) {
    const lines = [
      page.oldPath && `Path changed from ${page.oldPath}`,
      page.seo && "SEO title or description",
      page.size && "Page size",
      ...partLines(page.sections),
      ...partLines(page.shapes),
    ].filter(isLine);
    groups.push({ title: `Page ${page.path === "/" ? "Home" : page.path}`, lines });
  }
  for (const modal of diff.modals.changed) {
    const lines = [
      modal.oldName !== undefined && `Name changed from ${modal.oldName || "no name"}`,
      modal.size && "Modal size",
      ...partLines(modal.shapes),
    ].filter(isLine);
    groups.push({ title: modalName(modal.name), lines });
  }
  return groups.filter((group) => group.lines.length > 0);
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One line for each check that found something, in words an editor uses. */
export function describeChecks(checks: PublishChecks): string[] {
  const { deadButtons, unusedModals, emptyItems, drafts } = checks;
  return [
    deadButtons > 0 && `${count(deadButtons, "button leads", "buttons lead")} nowhere`,
    unusedModals > 0 && `${count(unusedModals, "modal", "modals")} that nothing opens`,
    emptyItems > 0 &&
      `${count(emptyItems, "empty item is", "empty items are")} left out of the site`,
    drafts > 0 && `${count(drafts, "draft is", "drafts are")} left out of the site`,
  ].filter(isLine);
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
  const problems = describeChecks(publishChecks(draft.doc));
  const hasCanvas = draft.doc.pages.some((page) => page.canvas);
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
            {describeDiff(diff).map((group, index) => (
              <li key={index}>
                {group.title && <span className="font-medium">{group.title}</span>}
                <ul className={group.title ? "ml-4 list-disc" : "list-disc pl-4"}>
                  {group.lines.map((line, at) => (
                    <li key={at}>{line}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(problems.length > 0 || hasCanvas) && (
        <section aria-labelledby={`${noteId}-checks`} className="grid gap-2 text-sm">
          <h3 id={`${noteId}-checks`} className="font-medium">
            Checks
          </h3>
          {problems.length > 0 ? (
            <ul className="list-disc pl-4">
              {problems.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">
              Every button leads somewhere, every modal opens, and nothing is left out.
            </p>
          )}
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

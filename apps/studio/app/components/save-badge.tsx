import { Badge } from "@site-builder/ui/components/badge";
import { cn } from "@site-builder/ui/lib/utils";
import type { SaveStatus } from "../lib/use-autosave";

/** `published`: saved, and nothing edited since this session's last publish. */
export type BadgeStatus = SaveStatus | "published";

const LABELS: Record<BadgeStatus, string> = {
  saved: "Draft saved",
  published: "Published",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  conflict: "Conflict",
  error: "Save failed, retrying on the next edit",
};

const DOT: Record<BadgeStatus, string> = {
  saved: "bg-success-dot",
  published: "bg-success-dot",
  unsaved: "bg-muted-foreground",
  saving: "animate-pulse bg-muted-foreground",
  conflict: "bg-destructive",
  error: "bg-destructive",
};

/** The draft's save state, announced politely so a screen reader hears it change. */
export function SaveBadge({ status }: { status: BadgeStatus }) {
  return (
    <Badge variant="outline" role="status" className="gap-1.5 px-2.5 text-sm font-normal">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", DOT[status])} />
      {LABELS[status]}
    </Badge>
  );
}

import { useSubmissions } from "@site-builder/sdk/react";
import { Badge } from "@site-builder/ui/components/badge";
import { Button } from "@site-builder/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import { ToggleGroup, ToggleGroupItem } from "@site-builder/ui/components/toggle-group";
import { useState } from "react";
import { describeError } from "../lib/errors";

const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * What visitors sent through the site's forms, newest first, 50 at a time. Owners and admins only:
 * the answers are personal data. `forms` are the form names the draft uses, for the filter.
 */
export function SubmissionsPanel({
  open,
  onOpenChange,
  siteId,
  forms,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteId: string;
  forms: string[];
}) {
  const [formId, setFormId] = useState<string | undefined>();
  const submissions = useSubmissions(siteId, formId, open);
  const items = submissions.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Submissions</DialogTitle>
          <DialogDescription>
            What visitors sent through your forms, newest first. These are personal details: share
            them with care.
          </DialogDescription>
        </DialogHeader>
        {forms.length > 1 && (
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Form"
            value={formId ?? ""}
            // Pressing the pressed item reports "": back to every form.
            onValueChange={(next) => setFormId(next || undefined)}
          >
            <ToggleGroupItem value="">All forms</ToggleGroupItem>
            {forms.map((form) => (
              <ToggleGroupItem key={form} value={form}>
                {form}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        {/* An error with data on screen is a failed `Load more`: keep what was loaded. */}
        {submissions.isError && (
          <p role="alert" className="text-sm text-destructive">
            {describeError(submissions.error)}
          </p>
        )}
        {!submissions.data ? (
          !submissions.isError && (
            <p role="status" className="text-sm text-muted-foreground">
              Loading submissions…
            </p>
          )
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No submissions yet. They show here when a visitor sends one of your forms.
          </p>
        ) : (
          <>
            <ol className="grid max-h-[28rem] gap-2 overflow-y-auto" aria-label="Submissions">
              {items.map((item) => (
                <li key={item.id} className="grid gap-2 rounded-lg border p-3 text-sm">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary">{item.formId}</Badge>
                    <time dateTime={item.createdAt}>{when.format(new Date(item.createdAt))}</time>
                  </div>
                  <dl className="grid grid-cols-[minmax(6rem,max-content)_1fr] gap-x-4 gap-y-1">
                    {Object.entries(item.data).map(([name, value]) => (
                      <div key={name} className="contents">
                        <dt className="text-muted-foreground">{name}</dt>
                        <dd className="break-words whitespace-pre-wrap">{String(value)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ol>
            {submissions.hasNextPage && (
              <Button
                variant="outline"
                className="justify-self-center"
                disabled={submissions.isFetchingNextPage}
                onClick={() => void submissions.fetchNextPage()}
              >
                {submissions.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

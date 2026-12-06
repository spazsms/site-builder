import type { SiteDocument } from "@site-builder/schema";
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
import { useState, type FormEvent } from "react";
import { nameError, pathError } from "../lib/pages";

export interface PageFields {
  name: string;
  path: string;
}

/** Add a page, or rename one (`page` set). The path is checked as it is typed and again on submit. */
export function PageDialog({
  doc,
  page,
  onSubmit,
  onClose,
}: {
  doc: SiteDocument;
  /** The page being edited; absent when adding. */
  page?: { id: string; name: string; path: string };
  onSubmit: (fields: PageFields) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(page?.name ?? "");
  const [path, setPath] = useState(page?.path ?? "/");
  // Errors show once a field has been touched, so a fresh dialog is not red.
  const [touched, setTouched] = useState({ name: false, path: false });
  const nameProblem = nameError(name.trim());
  const pathProblem = pathError(doc, path, page?.id);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (nameProblem || pathProblem) {
      setTouched({ name: true, path: true });
      return;
    }
    onSubmit({ name: name.trim(), path });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{page ? "Rename page" : "Add page"}</DialogTitle>
            <DialogDescription>
              The name is the page title in search results. The path is its address.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="page-name">Name</Label>
            <Input
              id="page-name"
              value={name}
              aria-invalid={touched.name && !!nameProblem}
              aria-describedby="page-name-error"
              onChange={(event) => setName(event.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
            />
            <p id="page-name-error" role="alert" className="min-h-4 text-xs text-destructive">
              {touched.name ? nameProblem : null}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="page-path">Path</Label>
            <Input
              id="page-path"
              value={path}
              aria-invalid={touched.path && !!pathProblem}
              aria-describedby="page-path-error"
              onChange={(event) => setPath(event.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, path: true }))}
            />
            <p id="page-path-error" role="alert" className="min-h-4 text-xs text-destructive">
              {touched.path ? pathProblem : null}
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{page ? "Save" : "Add page"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

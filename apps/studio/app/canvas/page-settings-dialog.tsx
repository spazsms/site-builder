import {
  DEFAULT_MODAL_SIZE,
  DEFAULT_PAGE_SIZE,
  MODAL_SIZES,
  PAGE_SIZES,
  type SizeTemplate,
} from "@site-builder/canvas";
import type { Modal, Page, SiteDocument } from "@site-builder/schema";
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
import { Textarea } from "@site-builder/ui/components/textarea";
import { useId, useState } from "react";
import { nameError, pathError } from "../lib/pages";
import { isHome, openedBy } from "./frames";
import { SizeChips } from "./size-chips";

/** What the dialog changes. Each call is an edit of the document; the caller makes it one undo step. */
export interface SettingsActions {
  rename: (name: string) => void;
  setPath: (path: string) => void;
  setDescription: (description: string) => void;
  resize: (size: { w: number; h: number }) => void;
  remove: () => void;
}

const MAX_DESCRIPTION = 160;

/**
 * Page settings, or modal settings: name, size, and for a page its address and the description that
 * search results show. A value that is not valid is shown with its reason and is not saved.
 */
export function PageSettingsDialog({
  doc,
  page,
  modal,
  actions,
  onClose,
}: {
  doc: SiteDocument;
  /** The page being edited, when no modal is. */
  page: Page;
  modal?: Modal;
  actions: SettingsActions;
  onClose: () => void;
}) {
  const ids = useId();
  const frame = modal ? modal.frame : page.canvas!;
  const [name, setName] = useState(modal ? modal.name : page.seo.title);
  const [path, setPath] = useState(page.path);
  const nameProblem = modal ? null : nameError(name.trim());
  const pathProblem = modal ? null : pathError(doc, path, page.id);
  const list = modal ? MODAL_SIZES : PAGE_SIZES;
  const active = list.find((q) => q.w === frame.w && q.h === frame.h)?.name ?? null;
  const fallback = modal ? DEFAULT_MODAL_SIZE : DEFAULT_PAGE_SIZE;
  const home = !modal && isHome(doc, page);
  const pick = (size: SizeTemplate | null) => actions.resize(size ?? fallback);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="text-[22px]">
            {modal ? "Modal settings" : "Page settings"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Change the name, size and address. Changes are saved as you make them.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor={`${ids}-name`}>Name</Label>
            <Input
              id={`${ids}-name`}
              value={name}
              maxLength={modal ? 200 : 70}
              aria-invalid={!!nameProblem}
              aria-describedby={`${ids}-name-note`}
              className="h-11 text-base"
              onChange={(event) => {
                const value = event.target.value;
                setName(value);
                // A page's name is its search title, which may not be empty; a modal's may.
                if (modal) actions.rename(value);
                else if (!nameError(value.trim())) actions.rename(value.trim());
              }}
            />
            <p id={`${ids}-name-note`} role="alert" className="min-h-4 text-xs text-destructive">
              {nameProblem}
            </p>
          </div>
          {!modal && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor={`${ids}-path`}>Address</Label>
                <Input
                  id={`${ids}-path`}
                  value={path}
                  disabled={home}
                  aria-invalid={!!pathProblem}
                  aria-describedby={`${ids}-path-note`}
                  className="h-11 text-base"
                  onChange={(event) => {
                    setPath(event.target.value);
                    if (!pathError(doc, event.target.value, page.id)) {
                      actions.setPath(event.target.value);
                    }
                  }}
                />
                <p
                  id={`${ids}-path-note`}
                  role="alert"
                  className="min-h-4 text-xs text-destructive"
                >
                  {pathProblem}
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${ids}-description`}>Search description</Label>
                <Textarea
                  id={`${ids}-description`}
                  value={page.seo.description}
                  maxLength={MAX_DESCRIPTION}
                  rows={2}
                  onChange={(event) => actions.setDescription(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  What search results show under the name. {page.seo.description.length} of{" "}
                  {MAX_DESCRIPTION}.
                </p>
              </div>
            </>
          )}
          <SizeChips
            label="Size template"
            list={list}
            none={{
              dims: modal
                ? `${DEFAULT_MODAL_SIZE.w} by ${DEFAULT_MODAL_SIZE.h}`
                : `${DEFAULT_PAGE_SIZE.w} wide`,
            }}
            active={active}
            onPick={pick}
          />
          <p className="text-[15px] text-muted-foreground">
            {modal
              ? `${frame.w} by ${frame.h}. ${openedBy(doc, modal.id)}`
              : `Address: ${page.path}`}
          </p>
        </div>
        <DialogFooter className="sm:justify-between">
          {home ? (
            <span />
          ) : (
            <Button type="button" variant="outline" onClick={actions.remove}>
              {modal ? "Delete modal" : "Delete page"}
            </Button>
          )}
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import {
  DEFAULT_MODAL_SIZE,
  DEFAULT_PAGE_SIZE,
  MODAL_SIZES,
  PAGE_SIZES,
  type SizeTemplate,
} from "@site-builder/canvas";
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
import { cn } from "@site-builder/ui/lib/utils";
import { AppWindow, FileText } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { SizeChips } from "./size-chips";

export type PageKind = "page" | "modal";
export interface NewPage {
  kind: PageKind;
  /** Empty when the person left the field alone: the caller uses the name offered. */
  name: string;
  size: SizeTemplate | null;
}

function Kind({
  on,
  icon,
  title,
  text,
  onClick,
}: {
  on: boolean;
  icon: ReactNode;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex flex-col items-start gap-1.5 rounded-xl border-2 p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig) [&_svg]:size-9",
        on ? "border-(--cv-sig)" : "border-border",
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-16 w-full items-center justify-center rounded-lg bg-muted text-muted-foreground"
      >
        {icon}
      </span>
      <span className="text-base font-medium">{title}</span>
      <span className="text-sm leading-snug text-muted-foreground">{text}</span>
    </button>
  );
}

/** "What kind of page is this?": a page with its own address, or a modal that a button opens. */
export function NewPageDialog({
  hint,
  onCreate,
  onClose,
}: {
  /** The name offered for each kind: "Page 2", "Modal 1". */
  hint: Record<PageKind, string>;
  onCreate: (page: NewPage) => void;
  onClose: () => void;
}) {
  const nameId = useId();
  const [kind, setKind] = useState<PageKind | null>(null);
  const [name, setName] = useState("");
  const [size, setSize] = useState<SizeTemplate | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (kind) onCreate({ kind, name: name.trim(), size });
  };
  const pick = (next: PageKind) => {
    // A size chosen for the other kind does not carry over.
    if (next !== kind) setSize(null);
    setKind(next);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[560px]">
        <form onSubmit={submit} noValidate className="grid gap-3">
          <DialogHeader>
            <DialogTitle className="text-[22px]">What kind of page is this?</DialogTitle>
            <DialogDescription className="sr-only">
              Choose a page with its own address, or a modal that a button opens.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-3">
            <Kind
              on={kind === "page"}
              icon={<FileText />}
              title="Standalone page"
              text="Has its own address. Buttons and links take people to it."
              onClick={() => pick("page")}
            />
            <Kind
              on={kind === "modal"}
              icon={<AppWindow />}
              title="Modal"
              text="Opens over the page from a button or link."
              onClick={() => pick("modal")}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              id={nameId}
              value={name}
              maxLength={70}
              placeholder={kind ? hint[kind] : ""}
              onChange={(event) => setName(event.target.value)}
              className="h-11 text-base"
            />
          </div>
          {kind && (
            <SizeChips
              label="Size template"
              list={kind === "modal" ? MODAL_SIZES : PAGE_SIZES}
              none={{
                dims:
                  kind === "modal"
                    ? `${DEFAULT_MODAL_SIZE.w} by ${DEFAULT_MODAL_SIZE.h}`
                    : `${DEFAULT_PAGE_SIZE.w} wide`,
              }}
              active={size?.name ?? null}
              onPick={setSize}
            />
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!kind}>
              {kind === "modal" ? "Create modal" : "Create page"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { Button } from "@site-builder/ui/components/button";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { Box, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { SaveBadge, type BadgeStatus } from "../components/save-badge";

export interface MenuItem {
  label: string;
  onSelect: () => void;
}

/** The site's name with its menu, and whether the draft is saved. Top left. */
export function SiteMenu({
  siteName,
  saveStatus,
  canRename,
  onRename,
  items,
}: {
  siteName: string;
  saveStatus: BadgeStatus;
  canRename: boolean;
  onRename: (name: string) => void;
  items: MenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const nameId = useId();
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={root} className="absolute top-4 left-4 z-20">
      <header className="flex h-12 max-w-[calc(100vw-32px)] items-center gap-1.5 overflow-hidden rounded-xl border bg-card px-1.5 text-card-foreground">
        <span
          aria-hidden="true"
          className="flex size-[34px] shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"
        >
          <Box className="size-[18px]" strokeWidth={1.75} />
        </span>
        <Button
          variant="ghost"
          aria-expanded={open}
          aria-label={`${siteName}, site menu`}
          onClick={() => setOpen((value) => !value)}
          className="min-w-0 px-2.5"
        >
          <span className="truncate">{siteName}</span>
          <ChevronDown className="size-3.5" />
        </Button>
        <SaveBadge
          status={saveStatus}
          className="border-0 bg-transparent text-muted-foreground max-[900px]:sr-only"
        />
      </header>
      {open && (
        <div className="absolute top-14 left-0 flex w-64 flex-col gap-1 rounded-xl border bg-card p-3 text-card-foreground">
          <div className="flex flex-col gap-1.5 pb-2">
            <Label htmlFor={nameId}>Site name</Label>
            <Input
              id={nameId}
              value={siteName}
              disabled={!canRename}
              maxLength={80}
              onChange={(event) => onRename(event.target.value)}
            />
          </div>
          {items.map((item) => (
            <Button
              key={item.label}
              variant="ghost"
              className="h-9 w-full justify-start px-2.5 font-normal"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

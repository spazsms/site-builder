import type { AssetPickerProps } from "@site-builder/editor-kit";
import { Button } from "@site-builder/ui/components/button";
import { Box, ImageIcon } from "lucide-react";
import { useState } from "react";
import { assetName, formatBytes } from "../lib/assets";
import { useEditor } from "../lib/editor-store";
import { BudgetBadge, MediaLibrary } from "./media-library";

/** An `asset` field: the chosen file's name and size (the design's model card) and a button to change it. */
export function AssetPicker({
  id,
  label,
  kind,
  value,
  onChange,
  invalid,
  describedBy,
}: AssetPickerProps) {
  const asset = useEditor((s) => s.doc?.assets[value]);
  const [open, setOpen] = useState(false);
  const Icon = kind === "image" ? ImageIcon : Box;
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-3 rounded-lg border p-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">
            {asset ? assetName(asset) : value ? `Missing file (${value})` : "No file chosen"}
          </p>
          {asset && <p className="text-xs text-muted-foreground">{formatBytes(asset.bytes)}</p>}
        </div>
        <Button
          id={id}
          variant="outline"
          size="sm"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          aria-label={`${value ? "Replace" : "Choose"} ${label.toLowerCase()}`}
          onClick={() => setOpen(true)}
        >
          {value ? "Replace" : "Choose"}
        </Button>
      </div>
      {asset && <BudgetBadge asset={asset} />}
      <MediaLibrary
        open={open}
        onOpenChange={setOpen}
        kind={kind}
        selected={value}
        onPick={onChange}
      />
    </div>
  );
}

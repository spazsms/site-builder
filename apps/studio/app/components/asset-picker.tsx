import type { AssetPickerProps } from "@site-builder/editor-kit";
import { useUploadAsset } from "@site-builder/sdk/react";
import { Button } from "@site-builder/ui/components/button";
import { Box, Camera, ImageIcon } from "lucide-react";
import { useContext, useState } from "react";
import { assetName, setAssetPoster, sizeText } from "../lib/assets";
import { SITE_ID } from "../lib/data";
import { useEditor } from "../lib/editor-store";
import { can } from "../lib/permissions";
import { PosterCapture } from "../lib/poster-capture";
import { BudgetBadge, MediaLibrary } from "./media-library";

const POSTER_FAILED =
  "The preview could not draw this scene. Scroll the preview to it, wait for the model, then try again.";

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
  const edit = useEditor((s) => s.edit);
  const canEdit = useEditor((s) => can(s.role, "media"));
  const capturePoster = useContext(PosterCapture);
  const upload = useUploadAsset(SITE_ID);
  const [open, setOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [posterError, setPosterError] = useState<string | null>(null);

  /** The preview draws the scene as it is now; the picture is uploaded and becomes the poster. */
  async function setPosterFromPreview() {
    if (!capturePoster) return;
    setPosterError(null);
    setCapturing(true);
    try {
      const image = await capturePoster();
      if (!image) return setPosterError(POSTER_FAILED);
      const type = image.type || "image/webp";
      const stored = await upload.mutateAsync(
        new File([image], `poster.${type === "image/png" ? "png" : "webp"}`, { type }),
      );
      edit((doc) => setAssetPoster(doc, value, stored.url), undefined, "media");
    } catch (failure) {
      setPosterError(failure instanceof Error ? failure.message : "The poster could not be saved.");
    } finally {
      setCapturing(false);
    }
  }
  const Icon = kind === "image" ? ImageIcon : Box;
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-3 rounded-lg border p-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          {/* break-all, not truncate: a nowrap name widens every grid around it. */}
          <p className="line-clamp-1 break-all text-sm font-medium">
            {asset ? assetName(asset) : value ? `Missing file (${value})` : "No file chosen"}
          </p>
          {asset && <p className="text-xs text-muted-foreground">{sizeText(asset)}</p>}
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
      {asset?.kind === "model" && capturePoster && canEdit && (
        <div className="grid gap-1">
          <Button
            variant="outline"
            size="sm"
            className="justify-self-start"
            disabled={capturing}
            onClick={() => void setPosterFromPreview()}
          >
            <Camera aria-hidden="true" /> {capturing ? "Capturing…" : "Use this view as poster"}
          </Button>
          <p className="text-xs text-muted-foreground">
            {asset.poster ? "Replaces the poster" : "No poster yet"}: the picture shown while the 3D
            scene loads or when WebGL is off.
          </p>
          {posterError && (
            <p role="alert" className="text-xs text-destructive">
              {posterError}
            </p>
          )}
        </div>
      )}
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

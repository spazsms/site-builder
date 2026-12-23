import { useUploadAsset } from "@site-builder/sdk/react";
import type { Asset } from "@site-builder/schema";
import { Badge } from "@site-builder/ui/components/badge";
import { Button } from "@site-builder/ui/components/button";
import { Input } from "@site-builder/ui/components/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import { Box, ImageIcon, Upload } from "lucide-react";
import { useRef, useState } from "react";
import {
  addAsset,
  assetName,
  MODEL_BUDGET_BYTES,
  newAssetId,
  overBudget,
  setAssetLicense,
  setAssetPoster,
  sizeText,
} from "../lib/assets";
import { SITE_ID } from "../lib/data";
import { MODEL_ACCEPT, uploadable } from "../lib/model-files";
import { useEditor } from "../lib/editor-store";
import { can } from "../lib/permissions";
import { PREVIEW_ORIGIN } from "../lib/preview-config";

const IMAGE_TYPES = "image/png,image/jpeg,image/webp,image/svg+xml";
const ACCEPT: Partial<Record<Asset["kind"], string>> = {
  // A model may name pictures, which are chosen with it.
  model: `${MODEL_ACCEPT},${IMAGE_TYPES}`,
  image: IMAGE_TYPES,
  gif: "image/gif",
  video: "video/mp4,video/webm",
  pdf: "application/pdf",
};

/** What the picker calls the file it is after, and the files it takes. */
const PICK: Partial<Record<Asset["kind"], [title: string, upload: string]>> = {
  model: [
    "Choose a 3D model",
    `Upload a 3D model (GLB, glTF, OBJ or USDZ, with the files it names). It is optimised on upload; keep it under ${MODEL_BUDGET_BYTES / 1_000_000} MB after that.`,
  ],
  image: ["Choose an image", "Upload a PNG, JPEG, WebP or GIF image. It is optimised on upload."],
  gif: ["Choose a GIF", "Upload a GIF."],
  video: ["Choose a video", "Upload an MP4 or WebM video."],
  pdf: ["Choose a PDF", "Upload a PDF file."],
};

/** Assets are served by the site, so a relative url resolves against the preview's origin. */
const srcOf = (url: string) => new URL(url, PREVIEW_ORIGIN).href;

function Thumb({ asset }: { asset: Asset }) {
  const image = asset.kind === "image" ? asset.url : asset.poster;
  return (
    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
      {image ? (
        <img src={srcOf(image)} alt="" className="size-full object-cover" />
      ) : asset.kind === "model" ? (
        <Box className="size-4 text-muted-foreground" aria-hidden="true" />
      ) : (
        <ImageIcon className="size-4 text-muted-foreground" aria-hidden="true" />
      )}
    </div>
  );
}

/** The size, and for a model whether it fits the 5 MB budget. */
export function BudgetBadge({ asset }: { asset: Asset }) {
  if (asset.kind !== "model") return null;
  return overBudget(asset) ? (
    <Badge className="bg-warning-tint text-warning">
      Over the {MODEL_BUDGET_BYTES / 1_000_000} MB budget
    </Badge>
  ) : (
    <Badge className="bg-success-tint text-success">
      Under the {MODEL_BUDGET_BYTES / 1_000_000} MB budget
    </Badge>
  );
}

/**
 * Every asset in the open document, with upload. Given `onPick` it is a picker: `kind` narrows the
 * list and what can be uploaded, and each row gets a "Use" button. The backend optimises an upload
 * (when it runs the asset pipeline); the document records the result as an asset, so it is an undo
 * step and autosaves like any edit.
 */
export function MediaLibrary({
  open,
  onOpenChange,
  kind,
  selected,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind?: Asset["kind"] | Asset["kind"][];
  selected?: string;
  onPick?: (assetId: string) => void;
}) {
  const assets = useEditor((s) => s.doc?.assets);
  const edit = useEditor((s) => s.edit);
  // A viewer can look at the library but not add to it.
  const canUpload = useEditor((s) => can(s.role, "media"));
  const upload = useUploadAsset(SITE_ID);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [posterFor, setPosterFor] = useState<string | null>(null);
  const posterInput = useRef<HTMLInputElement>(null);

  const kinds = kind === undefined ? null : Array.isArray(kind) ? kind : [kind];
  const rows = Object.entries(assets ?? {}).filter(
    ([, asset]) => !kinds || kinds.includes(asset.kind),
  );
  const accepted = kinds?.map((each) => ACCEPT[each]).filter((types) => types !== undefined);
  // A slot's first kind is the one it is for: an image slot also takes a GIF.
  const pick = onPick && kinds?.[0] ? PICK[kinds[0]] : undefined;
  const accept = accepted?.length ? accepted.join(",") : `${MODEL_ACCEPT},${IMAGE_TYPES}`;

  async function send(
    file: File,
    then: (uploaded: Awaited<ReturnType<typeof upload.mutateAsync>>) => void,
  ) {
    if (!canUpload) return;
    setError(null);
    try {
      then(await upload.mutateAsync(file));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The upload failed.");
    }
  }

  /** Uploads what was chosen; a model in another format goes up as one GLB. */
  async function addFiles(files: File[]) {
    if (!canUpload) return;
    let ready: File[];
    try {
      ready = await uploadable(files);
    } catch (failure) {
      return setError(failure instanceof Error ? failure.message : "The model could not be read.");
    }
    for (const file of ready) {
      await send(file, ({ kind: uploadedKind, url, bytes, originalBytes }) =>
        edit(
          (doc) => addAsset(doc, newAssetId(), { kind: uploadedKind, url, bytes, originalBytes }),
          undefined,
          "media",
        ),
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{pick?.[0] ?? (onPick ? "Choose a file" : "Media library")}</DialogTitle>
          <DialogDescription>
            {pick?.[1] ??
              `Upload a 3D model (GLB, glTF, OBJ or USDZ, with the files it names) or a PNG, JPEG or WebP image. Models and images are optimised when they are uploaded; keep models under ${MODEL_BUDGET_BYTES / 1_000_000} MB after that.`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            disabled={upload.isPending || !canUpload}
            onClick={() => fileInput.current?.click()}
          >
            <Upload /> {upload.isPending ? "Uploading…" : "Upload file"}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept={accept}
            multiple
            aria-label="Upload file"
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              if (files.length > 0) void addFiles(files);
            }}
          />
          <input
            ref={posterInput}
            type="file"
            accept={IMAGE_TYPES}
            aria-label="Upload poster image"
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              const target = posterFor;
              if (!file || !target) return;
              void send(file, ({ kind: uploadedKind, url }) => {
                if (uploadedKind !== "image") setError("A poster must be an image.");
                else edit((doc) => setAssetPoster(doc, target, url), undefined, "media");
              });
            }}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No files yet. Upload one to get started.</p>
        ) : (
          <ul className="grid gap-2">
            {rows.map(([id, asset]) => (
              <li key={id} className="flex flex-wrap items-center gap-3 rounded-lg border p-2.5">
                <Thumb asset={asset} />
                {/* A minimum width, so the controls wrap below a long size text instead of squeezing it. */}
                <div className="min-w-48 flex-1">
                  <p className="line-clamp-1 break-all text-sm font-medium">{assetName(asset)}</p>
                  <p className="text-xs text-muted-foreground">
                    {asset.kind} · {sizeText(asset)}
                    {asset.kind === "model" && (asset.poster ? " · poster set" : " · no poster")}
                  </p>
                </div>
                <BudgetBadge asset={asset} />
                <Input
                  className="h-8 w-28"
                  placeholder="Licence"
                  aria-label={`Licence for ${assetName(asset)}`}
                  maxLength={100}
                  value={asset.license ?? ""}
                  disabled={!canUpload}
                  onChange={(event) =>
                    edit(
                      (doc) => setAssetLicense(doc, id, event.target.value),
                      `license:${id}`,
                      "media",
                    )
                  }
                />
                {asset.kind === "model" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${asset.poster ? "Replace" : "Upload"} poster for ${assetName(asset)}`}
                    disabled={upload.isPending || !canUpload}
                    onClick={() => {
                      setPosterFor(id);
                      // The state is read when the file arrives, so the click can open the picker now.
                      posterInput.current?.click();
                    }}
                  >
                    {asset.poster ? "Replace poster" : "Add poster"}
                  </Button>
                )}
                {onPick && (
                  <Button
                    size="sm"
                    variant={id === selected ? "secondary" : "default"}
                    aria-label={`Use ${assetName(asset)}`}
                    onClick={() => {
                      onPick(id);
                      onOpenChange(false);
                    }}
                  >
                    {id === selected ? "In use" : "Use"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

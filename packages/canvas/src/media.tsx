import { useAsset, useMotionLevel } from "@site-builder/renderer";
import { SafeUrlSchema, type Asset, type Item } from "@site-builder/schema";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const subscribeNever = () => () => {};

/** The asset an item points at, if it is a file of one of `kinds` with an address that is safe. */
export function useMedia(assetId: string | null, kinds: Asset["kind"][]): Asset | null {
  const asset = useAsset(assetId ?? "");
  return asset && kinds.includes(asset.kind) && SafeUrlSchema.safeParse(asset.url).success
    ? asset
    : null;
}

// The schema has one member for `image` and `gif`, and one for `video` and `pdf`.
type PictureItem = Extract<Item, { type: "image" | "gif" }>;
type FileItem = Extract<Item, { type: "video" | "pdf" }>;

const size = (bytes: number) =>
  bytes >= 1_000_000
    ? `${(bytes / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1000))} KB`;

/**
 * A GIF. Until the script runs it is an ordinary `<img>`. A visitor who asks for reduced motion (or
 * a site whose motion is off) gets its first frame, drawn on a canvas, and a button either way
 * to pause it or to play it.
 */
export function GifView({
  item,
  eager,
  wrap,
}: {
  item: PictureItem;
  eager: boolean;
  /** Puts the picture in its link, if the item has one. The pause button stays outside it. */
  wrap: (picture: ReactNode) => ReactNode;
}) {
  const asset = useMedia(item.assetId, ["gif", "image"]);
  const reduced = useMotionLevel() === "off";
  // Null follows the visitor's setting; the button overrides it.
  const [choice, setChoice] = useState<boolean | null>(null);
  // The server draws the animated image; the first frame can only be drawn once the script runs.
  const ready = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = ready && (choice ?? reduced);
  const url = asset?.url;

  useEffect(() => {
    if (!still || !url) return;
    // A fresh image starts at its first frame, however far the one on the page has played.
    const probe = new Image();
    probe.onload = () => {
      const target = canvas.current;
      if (!target) return;
      target.width = probe.naturalWidth;
      target.height = probe.naturalHeight;
      target.getContext("2d")?.drawImage(probe, 0, 0);
    };
    probe.src = url;
    return () => {
      probe.onload = null;
    };
  }, [still, url]);

  if (!asset) return null;
  const label = item.alt.trim();
  return (
    <div className="cv-gif">
      {wrap(
        still ? (
          <canvas
            ref={canvas}
            className="cv-image"
            role={label ? "img" : "presentation"}
            aria-label={label || undefined}
          />
        ) : (
          <img
            className="cv-image"
            src={asset.url}
            alt={item.alt}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
          />
        ),
      )}
      {ready && (
        <button
          type="button"
          className="cv-gif-toggle"
          aria-label={still ? "Play animation" : "Pause animation"}
          aria-pressed={still}
          onClick={() => setChoice(!still)}
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            {still ? <path d="M4 2.5v11l9-5.5z" /> : <path d="M4 2h3v12H4zM9 2h3v12H9z" />}
          </svg>
        </button>
      )}
    </div>
  );
}

/** A video with the browser's own controls. It never plays by itself, so it never starts with sound. */
export function VideoView({ item }: { item: FileItem }) {
  const asset = useMedia(item.assetId, ["video"]);
  if (!asset) return null;
  return (
    // The document format has no caption file yet, so there is no track to offer.
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <video
      className="cv-video"
      src={asset.url}
      controls
      playsInline
      preload="metadata"
      aria-label={item.label.trim() || undefined}
    >
      <a href={asset.url}>{item.label.trim() || "Download the video"}</a>
    </video>
  );
}

/** A card with the document's name that opens the PDF in its own tab. */
export function PdfView({ item }: { item: FileItem }) {
  const asset = useMedia(item.assetId, ["pdf"]);
  if (!asset) return null;
  return (
    <a className="cv-pdf" href={asset.url} target="_blank" rel="noopener">
      <span className="cv-pdf-badge" aria-hidden="true">
        PDF
      </span>
      <span className="cv-pdf-text">
        <span className="cv-pdf-name">{item.label.trim() || "PDF document"}</span>
        <span className="cv-pdf-meta">
          PDF, {size(asset.bytes)}
          <span className="cv-sr-only"> (opens in a new tab)</span>
        </span>
      </span>
    </a>
  );
}

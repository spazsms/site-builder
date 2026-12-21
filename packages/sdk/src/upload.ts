import { MAX_UPLOAD_BYTES } from "@site-builder/contract";
import { UploadError } from "./errors";
import type { SiteDataProvider } from "./provider";
import { looksLikeSvg, sanitizeSvg } from "./svg";

export { MAX_UPLOAD_BYTES, UploadError };

/**
 * Uploads a file in the contract's three steps: `createUpload`, `sendUpload`, `completeUpload`.
 * Resolves with the stored asset; rejects with `UploadError` when the backend refuses the file.
 */
export async function uploadFile(provider: SiteDataProvider, siteId: string, file: File) {
  const signed = await provider.createUpload(siteId, {
    name: file.name || "file",
    contentType: file.type,
    bytes: file.size,
  });
  await provider.sendUpload(signed, file);
  return provider.completeUpload(siteId, signed.uploadId);
}

const ascii = (b: Uint8Array, at: number, text: string) =>
  [...text].every((char, i) => b[at + i] === char.charCodeAt(0));
const starts = (b: Uint8Array, ...head: number[]) => head.every((byte, i) => b[i] === byte);

/** The allowlist. Only the file's own bytes decide the type: a name or declared type can lie. */
const TYPES = [
  {
    type: "model/gltf-binary",
    kind: "model",
    ext: "glb",
    // "glTF" then version 2 (little endian).
    is: (b: Uint8Array) => ascii(b, 0, "glTF") && b[4] === 2 && b[5] === 0 && b[6] === 0,
  },
  {
    type: "image/png",
    kind: "image",
    ext: "png",
    is: (b: Uint8Array) => starts(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  },
  {
    type: "image/jpeg",
    kind: "image",
    ext: "jpg",
    is: (b: Uint8Array) => starts(b, 0xff, 0xd8, 0xff),
  },
  {
    type: "image/webp",
    kind: "image",
    ext: "webp",
    is: (b: Uint8Array) => ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP"),
  },
  { type: "image/svg+xml", kind: "image", ext: "svg", is: looksLikeSvg },
  // The next four are stored as sent: the pipeline does not touch them.
  {
    type: "image/gif",
    kind: "gif",
    ext: "gif",
    is: (b: Uint8Array) => ascii(b, 0, "GIF87a") || ascii(b, 0, "GIF89a"),
  },
  {
    type: "video/mp4",
    kind: "video",
    ext: "mp4",
    // An ISO base media file: a box of type "ftyp" whose brand is a video one. The same box starts
    // AVIF, HEIC and audio files, so the brand decides.
    is: (b: Uint8Array) => ascii(b, 4, "ftyp") && MP4_BRANDS.some((brand) => ascii(b, 8, brand)),
  },
  {
    type: "video/webm",
    kind: "video",
    ext: "webm",
    // An EBML header, whose DocType says "webm" (a Matroska file has the same start).
    is: (b: Uint8Array) =>
      starts(b, 0x1a, 0x45, 0xdf, 0xa3) &&
      Array.from({ length: 48 }, (_, i) => i + 4).some((at) => ascii(b, at, "webm")),
  },
  {
    type: "application/pdf",
    kind: "pdf",
    ext: "pdf",
    is: (b: Uint8Array) => ascii(b, 0, "%PDF-"),
  },
] as const;

const MP4_BRANDS = ["isom", "iso2", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V "];

/** The kinds the asset pipeline compresses. The others are stored as the person sent them. */
const isOptimised = (kind: string): kind is "model" | "image" =>
  kind === "model" || kind === "image";

const GENERIC = new Set(["", "application/octet-stream"]);

/**
 * Checks an upload and picks its storage key: a random id plus a slug of the original name, and an
 * extension from the detected type (never from the name). Everything off the allowlist is refused.
 * An SVG can carry script, so it is rebuilt by `sanitizeSvg` and the returned `bytes` (the ones to
 * store) are the rebuilt ones; for every other type they are the upload itself.
 */
export function prepareUpload(name: string, declaredType: string, bytes: Uint8Array) {
  if (bytes.length === 0) throw new UploadError(415, "The file is empty.");
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new UploadError(413, `The file is over ${MAX_UPLOAD_BYTES / 1_000_000} MB.`);
  }
  const found = TYPES.find((candidate) => candidate.is(bytes));
  const declared = declaredType.split(";")[0]!.trim().toLowerCase();
  if (!found || !(GENERIC.has(declared) || declared === found.type)) {
    throw new UploadError(
      415,
      "Upload a GLB model, a PNG, JPEG, WebP, SVG or GIF image, an MP4 or WebM video, or a PDF.",
    );
  }
  const slug =
    name
      .replace(/\.[^.]*$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "file";
  const random = crypto.getRandomValues(new Uint8Array(4));
  const id = [...random].map((n) => n.toString(16).padStart(2, "0")).join("");
  return {
    key: `${id}-${slug}.${found.ext}`,
    kind: found.kind,
    contentType: found.type,
    bytes: found.ext === "svg" ? sanitizeSvg(bytes) : bytes,
  };
}

/**
 * Compresses a checked file for the web (the asset pipeline). Resolves with the bytes to store and
 * their type. Throw to refuse the file: an error named `PipelineError`, as the asset pipeline's,
 * answers 415 with its message.
 */
export type OptimiseFile = (file: {
  kind: "model" | "image";
  bytes: Uint8Array;
}) => Promise<{ bytes: Uint8Array; contentType: string }>;

/**
 * Runs `optimise` on a file from `prepareUpload` and adds `originalBytes`, the size as uploaded.
 * Without an optimiser the file is stored as sent. An SVG is not optimised: `prepareUpload` rebuilt it.
 */
export async function optimiseUpload(
  file: ReturnType<typeof prepareUpload>,
  optimise?: OptimiseFile,
) {
  const originalBytes = file.bytes.length;
  if (!optimise || file.contentType === "image/svg+xml" || !isOptimised(file.kind)) {
    return { ...file, originalBytes };
  }
  try {
    const { bytes, contentType } = await optimise({ kind: file.kind, bytes: file.bytes });
    return { ...file, bytes, contentType, originalBytes };
  } catch (error) {
    // By name, so the sdk does not import the pipeline (and its native image library).
    if (error instanceof Error && error.name === "PipelineError") {
      throw new UploadError(415, error.message);
    }
    throw error;
  }
}

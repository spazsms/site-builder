import sharp from "sharp";
import { PipelineError } from "./errors.ts";

export const MAX_IMAGE_SIZE = 2048;

const FORMATS = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" } as const;

export interface ImageStats {
  originalBytes: number;
  bytes: number;
  width: number;
  height: number;
}

/**
 * Re-encodes a PNG, JPEG or WebP at most 2048 px on its long side, with EXIF, ICC and other
 * metadata stripped. The EXIF orientation is applied first so the picture does not turn.
 * SVG is not handled here: it stays with `sanitizeSvg`.
 */
export async function optimiseImage(
  bytes: Uint8Array,
): Promise<{ bytes: Uint8Array; mimeType: string; stats: ImageStats }> {
  try {
    const { format } = await sharp(bytes).metadata();
    if (format !== "png" && format !== "jpeg" && format !== "webp") {
      throw new PipelineError("unsupported", "Only PNG, JPEG and WebP images are accepted.");
    }
    const image = sharp(bytes)
      .rotate()
      .resize(MAX_IMAGE_SIZE, MAX_IMAGE_SIZE, { fit: "inside", withoutEnlargement: true });
    const encoded =
      format === "png"
        ? image.png({ compressionLevel: 9 })
        : format === "jpeg"
          ? image.jpeg({ quality: 85, mozjpeg: true })
          : image.webp({ quality: 85 });
    const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
    return {
      bytes: new Uint8Array(data),
      mimeType: FORMATS[format],
      stats: {
        originalBytes: bytes.byteLength,
        bytes: data.byteLength,
        width: info.width,
        height: info.height,
      },
    };
  } catch (error) {
    if (error instanceof PipelineError) throw error;
    throw new PipelineError("invalid", "The file is not a valid image.");
  }
}

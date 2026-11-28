---
name: file-upload-security
description: Secure file upload handling - type allowlists with magic-byte checks, size and count limits, random storage keys, private object storage with signed URLs, direct-to-S3 presigned uploads, image re-encoding and metadata stripping, malware scanning, SVG/archive dangers, and safe serving headers. Use when building any feature that accepts files (avatars, documents, attachments, imports) or serves user-uploaded content.
---

# Secure File Uploads

An upload endpoint lets strangers put bytes on your infrastructure. Treat every file as hostile until proven otherwise.

## Core rules

1. **Authenticate and rate-limit upload endpoints** (see `auth`, `rate-limiting`).
2. **Allowlist file types** by *content*, not by name or `Content-Type` header. Check magic bytes (`file-type` library) and allow only what the feature needs.
3. **Enforce size limits at every layer:** reverse proxy/platform, app (multer `limits`), and storage policy. Limit file count per request.
4. **Never use the user's filename for storage.** Generate a random key (`<entity>/<ownerId>/<uuid>.<ext-from-detected-type>`). Keep the original name only as sanitized display metadata.
5. **Store outside the web root**, ideally in private object storage (S3, R2, GCS, Azure Blob). Never in `public/` or a folder the server executes from.
6. **Serve through signed, expiring URLs** or an authorized download handler, with `Content-Disposition: attachment` for non-images, a correct `Content-Type`, and `X-Content-Type-Options: nosniff`. Prefer a separate domain for user content.
7. **Re-encode images** (sharp): this strips EXIF/GPS metadata and destroys polyglot payloads. Resize to the sizes you actually display.
8. **SVG is code** (it can contain scripts). Disallow it for user uploads, or sanitize and serve as attachment.
9. **Scan documents for malware** (ClamAV, or your cloud's scanning service) before they become available to other users. Use a quarantine → clean flow.
10. **Never extract archives blindly:** guard against zip bombs (total uncompressed size, file count) and zip slip (entry paths with `../`).
11. **Large files go direct to storage** with presigned uploads, so they never pass through (or exhaust memory on) your API server.
12. **Record every upload in the DB** (owner, key, detected MIME, size, sha256, status) and check ownership on download.

## Small files through the API (Express + multer + sharp + S3)

```ts
import multer from "multer";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";
import { randomUUID, createHash } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const upload = multer({
  storage: multer.memoryStorage(),            // OK for small files only
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1, fields: 5 },
});

router.post(
  "/me/avatar",
  requireAuth,
  uploadRateLimiter,
  upload.single("file"),
  async (req, res) => {
    if (!req.file) throw new ValidationError([{ path: "file", message: "File is required" }]);

    const detected = await fileTypeFromBuffer(req.file.buffer);  // magic bytes, not the header
    if (!detected || !ALLOWED_IMAGE_TYPES.has(detected.mime)) {
      throw new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Only JPEG, PNG or WebP images are allowed");
    }

    const output = await sharp(req.file.buffer, { limitInputPixels: 40_000_000 }) // pixel-bomb guard
      .rotate()                                   // apply EXIF orientation, then metadata is dropped
      .resize(512, 512, { fit: "cover" })
      .webp({ quality: 85 })
      .toBuffer();

    const key = `avatars/${req.user!.id}/${randomUUID()}.webp`;
    await s3.send(
      new PutObjectCommand({
        Bucket: env.UPLOAD_BUCKET,               // private bucket, public access blocked
        Key: key,
        Body: output,
        ContentType: "image/webp",
        CacheControl: "private, max-age=31536000, immutable",
      }),
    );

    const file = await filesRepo.create({
      ownerId: req.user!.id,
      key,
      mime: "image/webp",
      size: output.length,
      sha256: createHash("sha256").update(output).digest("hex"),
      originalName: sanitizeDisplayName(req.file.originalname),
      status: "ready",
    });
    res.status(201).json({ data: { id: file.id } });
  },
);
```
Multer errors (`LIMIT_FILE_SIZE`) should be mapped to 413 in the error handler.

## Large files: presigned direct upload

```ts
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";

// 1) Client asks for permission to upload
router.post("/uploads/presign", requireAuth, uploadRateLimiter, validate(PresignBody), async (req, res) => {
  const { mime, size } = res.locals.body;     // zod: mime in allowlist, size <= MAX_DOC_BYTES
  const key = `incoming/${req.user!.id}/${randomUUID()}`;
  const presigned = await createPresignedPost(s3, {
    Bucket: env.QUARANTINE_BUCKET,
    Key: key,
    Conditions: [
      ["content-length-range", 1, MAX_DOC_BYTES],   // enforced by S3, not by trust
      ["eq", "$Content-Type", mime],
    ],
    Fields: { "Content-Type": mime },
    Expires: 300,                                     // 5 minutes
  });
  await filesRepo.create({ ownerId: req.user!.id, key, mime, size, status: "pending" });
  res.json({ data: presigned });                     // { url, fields }
});

// 2) Client POSTs the file straight to S3 with those fields.
// 3) A storage event (or a /complete call) triggers a worker that:
//    downloads → checks magic bytes → scans for malware → (re-encodes images)
//    → moves to the private "clean" bucket → marks status "ready" (or "rejected").
```

## Serving files

```ts
router.get("/files/:id", requireAuth, validate(IdParams, "params"), async (req, res) => {
  const file = await filesRepo.findOne({ id: res.locals.params.id, ownerId: req.user!.id });
  if (!file || file.status !== "ready") throw new NotFoundError("File");
  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: env.UPLOAD_BUCKET,
      Key: file.key,
      ResponseContentDisposition: `attachment; filename="${encodeURIComponent(file.originalName)}"`,
      ResponseContentType: file.mime,
    }),
    { expiresIn: 60 },
  );
  res.redirect(302, url);
});
```

## Display-name sanitizing

```ts
export function sanitizeDisplayName(name: string): string {
  return name
    .normalize("NFKC")
    .replace(/[/\\?%*:|"<>\x00-\x1F]/g, "_")  // path separators, control chars, reserved chars
    .slice(0, 150) || "file";
}
```

## Frontend

- `accept="image/jpeg,image/png,image/webp"` and a client-side size check give fast feedback, but are **not** security.
- Show progress for large uploads; allow cancel (AbortController / XHR abort).
- Render user images with `<img>` from your signed URL or CDN, never inject user files as HTML.

## Checklist

- [ ] Auth + rate limit on upload endpoints
- [ ] Type allowlist verified with magic bytes; SVG/HTML/executables rejected
- [ ] Size/count limits at proxy, app and storage policy
- [ ] Random storage keys; original name only as sanitized metadata
- [ ] Private bucket; downloads via short-lived signed URLs or authorized handler
- [ ] `Content-Disposition`, correct `Content-Type`, `nosniff` on served files
- [ ] Images re-encoded (metadata stripped); documents malware-scanned before release
- [ ] Archive extraction guarded against zip bombs and zip slip
- [ ] Upload records with owner, hash and status; ownership checked on download

## Related skills
`backend-security`, `input-validation`, `rate-limiting`, `auth`, `caching`

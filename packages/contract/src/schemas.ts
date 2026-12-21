import { z } from "zod";

/** The most one upload may weigh. The 5 MB model budget is a warning in the studio, not a limit. */
export const MAX_UPLOAD_BYTES = 50_000_000;

/** Ids in paths and bodies: also safe to use in a file name or a storage key. */
export const IdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,100}$/, "Use 1-100 letters, digits, _ or -");

export const RoleSchema = z.enum(["owner", "admin", "editor", "viewer"]);

export const UserSchema = z.object({ id: IdSchema, name: z.string().min(1).max(200) });

/** A member of a site, and the answer of `GET /me` (the signed-in user and their role). */
export const MemberSchema = z.object({ user: UserSchema, role: RoleSchema });

/** Body of `PUT /sites/{id}/members/{userId}`. */
export const SetRoleSchema = z.object({ role: RoleSchema });

/** A published snapshot. Publishing makes one; rolling back to one makes another. */
export const VersionSchema = z.object({
  id: IdSchema,
  createdAt: z.iso.datetime({ offset: true }),
  createdBy: UserSchema,
  note: z.string().max(500).optional(),
});

/** Body of `POST /sites/{id}/publish`. */
export const PublishSchema = z.object({ note: z.string().max(500).optional() });

/** Body of `POST /sites/{id}/uploads`: what the client is about to send. The file itself decides its type on completion. */
export const UploadIntentSchema = z.object({
  name: z.string().min(1).max(200),
  contentType: z.string().max(100),
  bytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
});

/**
 * Where to send the file: one request with `method`, `headers` and the file as the body, before
 * `expiresAt`. Then `POST /sites/{id}/uploads/{uploadId}/complete`. A storage service (Supabase,
 * S3) or the backend itself can be the target.
 */
export const SignedUploadSchema = z.object({
  uploadId: IdSchema,
  url: z.string().min(1),
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  expiresAt: z.iso.datetime({ offset: true }),
});

/**
 * A stored file of a site. The studio copies `kind`, `url`, `bytes` and `originalBytes` into the
 * document's asset record. `originalBytes` is the size as uploaded: it equals `bytes` unless the
 * asset pipeline compressed the file.
 */
export const StoredAssetSchema = z.object({
  id: IdSchema,
  kind: z.enum(["model", "image", "gif", "video", "pdf"]),
  url: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  originalBytes: z.number().int().nonnegative(),
  contentType: z.string().max(100),
  createdAt: z.iso.datetime({ offset: true }),
});

/**
 * The hidden field every form renders and people leave empty. A submission that fills it is
 * accepted (so a bot sees success) and thrown away; the field is never stored.
 */
export const HONEYPOT_FIELD = "website";

/** Body of `POST /sites/{id}/forms/{formId}/submissions`: flat fields only, size-capped. */
export const FormSubmissionSchema = z
  .record(z.string().min(1).max(64), z.union([z.string().max(5000), z.number(), z.boolean()]))
  .refine((data) => Object.keys(data).length <= 50, "At most 50 fields");

/** One stored submission, as `listSubmissions` returns it (never the honeypot field). */
export const SubmissionSchema = z.object({
  id: z.string().min(1).max(200),
  formId: IdSchema,
  data: FormSubmissionSchema,
  createdAt: z.iso.datetime({ offset: true }),
});

/** Submissions per page of `listSubmissions`. */
export const SUBMISSIONS_PAGE_SIZE = 50;

/**
 * A page of submissions, newest first. `nextCursor` is opaque: pass it back as `cursor` for the
 * next page; null on the last page.
 */
export const SubmissionPageSchema = z.object({
  items: z.array(SubmissionSchema).max(SUBMISSIONS_PAGE_SIZE),
  nextCursor: z.string().max(500).nullable(),
});

/** One invalid field of a 422: `pointer` is a JSON Pointer (RFC 6901) into the request body. */
export const FieldErrorSchema = z.object({ pointer: z.string(), detail: z.string() });

/** Every error response: Problem Details (RFC 9457), `application/problem+json`. */
export const ProblemSchema = z
  .object({
    type: z.string().default("about:blank"),
    title: z.string(),
    status: z.number().int().min(400).max(599),
    detail: z.string().optional(),
    instance: z.string().optional(),
    /** Only on 422. */
    errors: z.array(FieldErrorSchema).optional(),
  })
  .loose();

export type Role = z.infer<typeof RoleSchema>;
export type User = z.infer<typeof UserSchema>;
export type Member = z.infer<typeof MemberSchema>;
export type Version = z.infer<typeof VersionSchema>;
export type UploadIntent = z.infer<typeof UploadIntentSchema>;
export type SignedUpload = z.infer<typeof SignedUploadSchema>;
export type StoredAsset = z.infer<typeof StoredAssetSchema>;
export type FormSubmission = z.infer<typeof FormSubmissionSchema>;
export type Submission = z.infer<typeof SubmissionSchema>;
export type SubmissionPage = z.infer<typeof SubmissionPageSchema>;
export type FieldError = z.infer<typeof FieldErrorSchema>;
export type Problem = z.infer<typeof ProblemSchema>;

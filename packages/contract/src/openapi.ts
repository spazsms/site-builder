import { SiteDocumentSchema } from "@site-builder/schema";
import { z } from "zod";
import { ACCESS } from "./access";
import type { Operation } from "./access";
import {
  FormSubmissionSchema,
  SubmissionPageSchema,
  IdSchema,
  MemberSchema,
  ProblemSchema,
  PublishSchema,
  SetRoleSchema,
  SignedUploadSchema,
  StoredAssetSchema,
  UploadIntentSchema,
  VersionSchema,
} from "./schemas";

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ "application/json": { schema } });
const body = (name: string, required = true) => ({ required, content: json(ref(name)) });
const ok = (status: number, description: string, schema?: object, headers?: object) => ({
  [status]: { description, ...(headers && { headers }), ...(schema && { content: json(schema) }) },
});
const errors = (...names: string[]) =>
  Object.fromEntries(
    names.map((name) => [RESPONSES[name]!.status, { $ref: `#/components/responses/${name}` }]),
  );
const param = (name: string, description: string) => ({
  name,
  in: "path",
  required: true,
  description,
  schema: ref("Id"),
});
const siteId = param("siteId", "The site.");

/** Every error answer: Problem Details (RFC 9457). */
const RESPONSES: Record<string, { status: number; description: string; headers?: object }> = {
  BadRequest: { status: 400, description: "Malformed request (bad JSON, bad If-Match)." },
  Unauthorized: { status: 401, description: "Not signed in, or the session ended." },
  Forbidden: { status: 403, description: "Signed in, but the role does not allow it." },
  NotFound: { status: 404, description: "Unknown site, version, upload or member." },
  PreconditionFailed: {
    status: 412,
    description: "The If-Match etag is stale: someone else saved the draft first.",
  },
  PayloadTooLarge: { status: 413, description: "The body or file is too large." },
  UnsupportedMediaType: {
    status: 415,
    description: "Wrong Content-Type, or a file type that is not accepted.",
  },
  UnprocessableContent: {
    status: 422,
    description: "Validation failed; `errors` holds a JSON Pointer and a message per field.",
  },
  PreconditionRequired: { status: 428, description: "If-Match is required." },
  TooManyRequests: {
    status: 429,
    description: "Rate limited.",
    headers: {
      "Retry-After": { description: "Seconds to wait.", schema: { type: "integer", minimum: 0 } },
    },
  },
  NotImplemented: { status: 501, description: "Uploads are not configured on this backend." },
};

const ETAG = {
  ETag: { description: "The draft's etag, quoted.", required: true, schema: { type: "string" } },
};

function operation(id: Operation, summary: string, spec: Record<string, unknown>) {
  const access = ACCESS[id];
  const signedIn = access !== "public";
  return {
    operationId: id,
    summary,
    description:
      access === "public"
        ? "Public."
        : access === "signed-in"
          ? "Any signed-in user."
          : `Role needed: ${access} or above.`,
    "x-required-role": access,
    ...(!signedIn && { security: [] }),
    ...spec,
    responses: {
      ...(spec.responses as object),
      ...(signedIn && errors("Unauthorized")),
      ...(access !== "public" && access !== "signed-in" && errors("Forbidden")),
    },
  };
}

/** The OpenAPI 3.0 document of the REST contract, built from the same Zod schemas the SDK uses. */
export function buildOpenApi() {
  const registry = z.registry<{ id: string }>();
  const schemas = {
    Id: IdSchema,
    SiteDocument: SiteDocumentSchema,
    Member: MemberSchema,
    Version: VersionSchema,
    Publish: PublishSchema,
    SetRole: SetRoleSchema,
    UploadIntent: UploadIntentSchema,
    SignedUpload: SignedUploadSchema,
    StoredAsset: StoredAssetSchema,
    FormSubmission: FormSubmissionSchema,
    SubmissionPage: SubmissionPageSchema,
    Problem: ProblemSchema,
  };
  for (const [id, schema] of Object.entries(schemas)) registry.add(schema, { id });
  const generated = z.toJSONSchema(registry, {
    target: "openapi-3.0",
    uri: (id) => `#/components/schemas/${id}`,
  }).schemas;
  // The generator adds `$id` and a draft `$schema` to each component; OpenAPI 3.0 allows neither.
  const components = Object.fromEntries(
    Object.entries(generated).map(([id, schema]) => {
      const rest: Record<string, unknown> = { ...schema };
      delete rest.$id;
      delete rest.$schema;
      return [id, rest];
    }),
  );

  const site = "/sites/{siteId}";
  return {
    openapi: "3.0.3",
    info: {
      title: "Site Builder backend contract",
      version: "1.0.0",
      description:
        "Any backend that implements these routes and passes the conformance suite (packages/contract/conformance) is supported. Errors are Problem Details (RFC 9457). Generated from packages/contract: run `npm run contract:build`, never edit by hand.",
    },
    servers: [{ url: "/api" }],
    security: [{ cookieAuth: [] }, { bearerAuth: [] }],
    paths: {
      [`${site}/published`]: {
        get: operation("getPublishedSite", "The published site document", {
          parameters: [siteId],
          responses: { ...ok(200, "The document.", ref("SiteDocument")), ...errors("NotFound") },
        }),
      },
      [`${site}/draft`]: {
        get: operation("getDraft", "The working copy and its etag", {
          parameters: [siteId],
          responses: {
            ...ok(200, "The draft.", ref("SiteDocument"), ETAG),
            ...errors("NotFound"),
          },
        }),
        put: operation("saveDraft", "Replace the draft (optimistic locking)", {
          parameters: [
            siteId,
            {
              name: "If-Match",
              in: "header",
              required: true,
              description: "The quoted etag the client loaded.",
              schema: { type: "string" },
            },
          ],
          requestBody: body("SiteDocument"),
          responses: {
            ...ok(200, "Saved; the new etag is in the header.", { type: "object" }, ETAG),
            ...errors(
              "BadRequest",
              "NotFound",
              "PreconditionFailed",
              "PayloadTooLarge",
              "UnsupportedMediaType",
              "UnprocessableContent",
              "PreconditionRequired",
            ),
          },
        }),
      },
      [`${site}/publish`]: {
        post: operation("publish", "Publish the draft as a new version", {
          parameters: [siteId],
          requestBody: body("Publish", false),
          responses: {
            ...ok(201, "The new version.", ref("Version")),
            ...errors("NotFound", "UnprocessableContent"),
          },
        }),
      },
      [`${site}/versions`]: {
        get: operation("listVersions", "Published versions, newest first", {
          parameters: [siteId],
          responses: {
            ...ok(200, "The versions.", { type: "array", items: ref("Version") }),
            ...errors("NotFound"),
          },
        }),
      },
      [`${site}/versions/{versionId}/rollback`]: {
        post: operation("rollback", "Publish an earlier version again (also the new draft)", {
          parameters: [siteId, param("versionId", "The version to restore.")],
          responses: { ...ok(201, "The new version.", ref("Version")), ...errors("NotFound") },
        }),
      },
      [`${site}/uploads`]: {
        post: operation("createUpload", "Get a signed target for one file", {
          description:
            "Send the file with one request as the answer says (method, url, headers), before expiresAt, then complete the upload. The target may be storage (Supabase, S3) or a route of the backend.",
          parameters: [siteId],
          requestBody: body("UploadIntent"),
          responses: {
            ...ok(201, "Where to send the file.", ref("SignedUpload")),
            ...errors(
              "NotFound",
              "PayloadTooLarge",
              "UnsupportedMediaType",
              "UnprocessableContent",
              "NotImplemented",
            ),
          },
        }),
      },
      [`${site}/uploads/{uploadId}/complete`]: {
        post: operation("completeUpload", "Check the sent file and record it", {
          description:
            "The file's own bytes decide its type (GLB, PNG, JPEG, WebP, SVG); SVGs are sanitised. 413 when larger than announced.",
          parameters: [siteId, param("uploadId", "From createUpload.")],
          responses: {
            ...ok(201, "The stored asset.", ref("StoredAsset")),
            ...errors(
              "NotFound",
              "PayloadTooLarge",
              "UnsupportedMediaType",
              "UnprocessableContent",
            ),
          },
        }),
      },
      [`${site}/assets`]: {
        get: operation("listAssets", "Stored files, oldest first", {
          parameters: [siteId],
          responses: {
            ...ok(200, "The assets.", { type: "array", items: ref("StoredAsset") }),
            ...errors("NotFound"),
          },
        }),
      },
      [`${site}/forms/{formId}/submissions`]: {
        post: operation("submitForm", "Submit a form", {
          description:
            "Rate-limited per client. A submission that fills the honeypot field `website` is answered 204 and discarded.",
          parameters: [siteId, param("formId", "The form.")],
          requestBody: body("FormSubmission"),
          responses: {
            ...ok(204, "Received."),
            ...errors(
              "NotFound",
              "UnsupportedMediaType",
              "UnprocessableContent",
              "TooManyRequests",
            ),
          },
        }),
      },
      [`${site}/forms/submissions`]: {
        get: operation("listSubmissions", "Stored form submissions, newest first", {
          description:
            "Owners and admins only: submissions hold personal data. 50 a page; pass `nextCursor` back as `cursor` for the next page. Submissions that filled the honeypot are never stored.",
          parameters: [
            siteId,
            {
              name: "formId",
              in: "query",
              required: false,
              description: "Only this form.",
              schema: ref("Id"),
            },
            {
              name: "cursor",
              in: "query",
              required: false,
              description:
                "The `nextCursor` of the previous page. A cursor the backend does not know is 422.",
              schema: { type: "string", maxLength: 500 },
            },
          ],
          responses: {
            ...ok(200, "One page.", ref("SubmissionPage")),
            ...errors("NotFound", "UnprocessableContent"),
          },
        }),
      },
      "/me": {
        get: operation("me", "The signed-in user and their role", {
          responses: ok(200, "The member.", ref("Member")),
        }),
      },
      [`${site}/members`]: {
        get: operation("listMembers", "Members of the site", {
          parameters: [siteId],
          responses: {
            ...ok(200, "The members.", { type: "array", items: ref("Member") }),
            ...errors("NotFound"),
          },
        }),
      },
      [`${site}/members/{userId}`]: {
        put: operation("setRole", "Change a member's role", {
          description:
            "Admins cannot change an owner or make one. A site keeps at least one owner (422).",
          parameters: [siteId, param("userId", "The member.")],
          requestBody: body("SetRole"),
          responses: { ...ok(204, "Changed."), ...errors("NotFound", "UnprocessableContent") },
        }),
      },
      "/__test/reset": {
        post: {
          operationId: "testReset",
          summary: "Reset all data to the seed (test environments only)",
          description:
            "Lets the conformance suite run repeatably. Must answer 404 outside a test environment.",
          security: [],
          responses: { ...ok(204, "Reset."), ...errors("NotFound") },
        },
      },
    },
    components: {
      schemas: components,
      responses: Object.fromEntries(
        Object.entries(RESPONSES).map(([name, { description, headers }]) => [
          name,
          {
            description,
            ...(headers && { headers }),
            content: { "application/problem+json": { schema: ref("Problem") } },
          },
        ]),
      ),
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "session",
          description:
            "A session cookie (the name is the backend's). Unsafe methods also need the CSRF token the backend sets, sent back in a header; the rest adapter's `cookie` auth mode does this.",
        },
        bearerAuth: { type: "http", scheme: "bearer", description: "An access token or API key." },
      },
    },
  };
}

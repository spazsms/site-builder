import { Document, NodeIO } from "@gltf-transform/core";
import { ACCESS, HONEYPOT_FIELD, RoleSchema, allows } from "@site-builder/contract";
import type { Operation, Role } from "@site-builder/contract";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  UploadError,
  ValidationError,
  uploadFile,
} from "@site-builder/sdk";
import type { SiteDataProvider } from "@site-builder/sdk";
import { buttonItem, canvasSite, shape } from "@site-builder/schema/testing/canvas";
import { beforeEach, describe, expect, it } from "vitest";

/** What the suite needs from a backend. */
export interface ConformanceTarget {
  name: string;
  /** A site the seed creates. Its seed has one member per role. */
  siteId: string;
  /** The SDK signed in as the seed member with `role`, or anonymous (null). */
  as(role: Role | null): SiteDataProvider;
  /** The seed member's user id for `role`. */
  userId(role: Role): string;
  /** Back to the seed (`POST /__test/reset` for a REST backend). */
  reset(): Promise<void>;
  /** The backend runs an asset pipeline: uploaded models and images may come back smaller. Omit when files are stored as sent. */
  pipeline?: boolean;
  /** Form submissions one client may send before a 429. Omit when the target has no limit (in-process adapters). */
  formLimit?: number;
  /**
   * Stores `count` submissions of `formId` at once, past the rate limit (a local seed hook, like
   * `reset`). Omit when the backend has none: the paging case is then skipped.
   */
  seedSubmissions?(formId: string, count: number): Promise<void>;
}

/** A real 1 x 1 PNG: an asset pipeline refuses bytes that only start like one. */
const PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
);

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
/** One small file of each type that is stored as sent: the bytes decide the type, not the name. */
const AS_SENT = [
  {
    kind: "gif",
    type: "image/gif",
    name: "loop.gif",
    bytes: Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) =>
      c.charCodeAt(0),
    ),
  },
  {
    kind: "video",
    type: "video/mp4",
    name: "clip.mp4",
    bytes: Uint8Array.from([0, 0, 0, 24, ...ascii("ftypisom"), 0, 0, 2, 0, ...ascii("isomiso2")]),
  },
  {
    kind: "video",
    type: "video/webm",
    name: "clip.webm",
    bytes: Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84, ...ascii("webm")]),
  },
  {
    kind: "pdf",
    type: "application/pdf",
    name: "Spec Sheet.pdf",
    bytes: Uint8Array.from(ascii("%PDF-1.4\n%%EOF\n")),
  },
] as const;

/** A GLB that compresses well: a flat grid of 128 x 128 vertices. */
async function gridModel() {
  const size = 128;
  const positions = new Float32Array(size * size * 3);
  const indices = new Uint32Array((size - 1) * (size - 1) * 6);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) positions.set([x / size, y / size, 0], (y * size + x) * 3);
  }
  let at = 0;
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const a = y * size + x;
      indices.set([a, a + 1, a + size, a + 1, a + size + 1, a + size], at);
      at += 6;
    }
  }
  const document = new Document();
  const buffer = document.createBuffer();
  const primitive = document
    .createPrimitive()
    .setAttribute(
      "POSITION",
      document.createAccessor().setType("VEC3").setArray(positions).setBuffer(buffer),
    )
    .setIndices(document.createAccessor().setType("SCALAR").setArray(indices).setBuffer(buffer));
  const mesh = document.createMesh().addPrimitive(primitive);
  document.createScene().addChild(document.createNode().setMesh(mesh));
  return new NodeIO().writeBinary(document);
}
const file = (bytes: Uint8Array | string, name: string, type = "") =>
  new File([typeof bytes === "string" ? bytes : (bytes as BlobPart)], name, { type });

/**
 * The conformance suite: a backend is supported when every test passes (docs/PLAN.md). Call it
 * inside a Vitest test file, once per target.
 */
export function describeConformance(target: ConformanceTarget) {
  const id = target.siteId;
  const owner = () => target.as("owner");

  describe(`conformance: ${target.name}`, () => {
    beforeEach(() => target.reset());

    describe("drafts", () => {
      it("saves a draft and reads it back with a new etag", async () => {
        const editor = target.as("editor");
        const first = await editor.getDraft(id);
        const edited = { ...first.doc, site: { ...first.doc.site, name: "Conformance" } };
        const { etag } = await editor.saveDraft(id, edited, first.etag);
        expect(etag).not.toBe(first.etag);
        const again = await target.as("viewer").getDraft(id);
        expect(again).toEqual({ doc: edited, etag });
      });

      it("rejects a stale etag with 412 and keeps the first save", async () => {
        const first = await owner().getDraft(id);
        const rename = (name: string) => ({ ...first.doc, site: { ...first.doc.site, name } });
        await owner().saveDraft(id, rename("Mine"), first.etag);
        await expect(owner().saveDraft(id, rename("Theirs"), first.etag)).rejects.toBeInstanceOf(
          ConflictError,
        );
        expect((await owner().getDraft(id)).doc.site.name).toBe("Mine");
      });

      it("rejects an invalid document with 422 and a pointer per field", async () => {
        const { doc, etag } = await owner().getDraft(id);
        const error = await owner()
          .saveDraft(id, { ...doc, pages: [] }, etag)
          .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ValidationError);
        expect((error as ValidationError).errors).toContainEqual(
          expect.objectContaining({ pointer: "/pages" }),
        );
      });

      it("rejects a script link or a huge text with 422 and saves nothing", async () => {
        const { doc, etag } = await owner().getDraft(id);
        const withSection = (props: Record<string, unknown>) => ({
          ...doc,
          pages: doc.pages.map((page, i) =>
            i === 0
              ? {
                  ...page,
                  sections: [...page.sections, { id: "hostile", type: "content.nav", props }],
                }
              : page,
          ),
        });
        const hostile = [
          { brand: "x", links: [{ label: "x", href: "javascript:alert(1)" }] },
          { brand: "x", links: [{ label: "x", href: "data:text/html,<script>alert(1)</script>" }] },
          { brand: "x".repeat(10_001), links: [] },
        ];
        for (const props of hostile) {
          await expect(owner().saveDraft(id, withSection(props), etag)).rejects.toBeInstanceOf(
            ValidationError,
          );
        }
        expect((await owner().getDraft(id)).etag).toBe(etag);
      });

      it("saves and publishes a canvas page with a modal", async () => {
        const { doc, etag } = await owner().getDraft(id);
        const canvas = { ...canvasSite(), site: doc.site };
        await owner().saveDraft(id, canvas, etag);
        expect((await owner().getDraft(id)).doc).toEqual(canvas);
        await owner().publish(id);
        expect(await target.as(null).getPublishedSite(id)).toEqual(canvas);
      });

      it("rejects a script link, a used id or a misplaced close on a canvas page", async () => {
        const { doc, etag } = await owner().getDraft(id);
        const hostile = [
          shape("bad", [buttonItem("b", { type: "link", href: "javascript:alert(1)" })]),
          shape("headline", []),
          shape("bad", [buttonItem("b", { type: "close" })]),
        ];
        for (const bad of hostile) {
          const canvas = { ...canvasSite(), site: doc.site };
          canvas.pages[0]!.canvas!.shapes.push(bad);
          await expect(owner().saveDraft(id, canvas, etag)).rejects.toBeInstanceOf(ValidationError);
        }
        expect((await owner().getDraft(id)).etag).toBe(etag);
      });

      it("answers 404 for an unknown site", async () => {
        await expect(owner().getDraft("conformance_missing")).rejects.toBeInstanceOf(NotFoundError);
      });
    });

    describe("publishing", () => {
      it("publishes the draft, lists versions newest first and rolls back", async () => {
        const rename = async (name: string) => {
          const { doc, etag } = await owner().getDraft(id);
          await owner().saveDraft(id, { ...doc, site: { ...doc.site, name } }, etag);
        };
        await rename("First");
        const first = await target.as("admin").publish(id, "Launch");
        expect(first).toMatchObject({ note: "Launch", createdBy: { id: target.userId("admin") } });
        expect((await target.as(null).getPublishedSite(id)).site.name).toBe("First");
        await rename("Second");
        const second = await owner().publish(id);
        const versions = await target.as("viewer").listVersions(id);
        expect(versions.map((v) => v.id)).toEqual([second.id, first.id]);

        const stale = await owner().getDraft(id);
        const back = await owner().rollback(id, first.id);
        expect(back.id).not.toBe(first.id);
        expect((await owner().getPublishedSite(id)).site.name).toBe("First");
        expect((await owner().getDraft(id)).doc.site.name).toBe("First");
        await expect(owner().saveDraft(id, stale.doc, stale.etag)).rejects.toBeInstanceOf(
          ConflictError,
        );
        expect(await owner().listVersions(id)).toHaveLength(3);
        await expect(owner().rollback(id, "conformance-missing")).rejects.toBeInstanceOf(
          NotFoundError,
        );
      });
    });

    describe("uploads", () => {
      it("uploads an image, then lists it", async () => {
        const asset = await uploadFile(target.as("editor"), id, file(PNG, "Hero Image.png"));
        expect(asset).toMatchObject({
          kind: "image",
          originalBytes: PNG.length,
          contentType: "image/png",
        });
        // Without a pipeline the file is stored as sent.
        if (!target.pipeline) expect(asset.bytes).toBe(PNG.length);
        expect(await target.as("viewer").listAssets(id)).toContainEqual(asset);
      });

      it.each(AS_SENT)("uploads a $type file and stores it as sent", async (sent) => {
        const asset = await uploadFile(
          target.as("editor"),
          id,
          file(sent.bytes, sent.name, sent.type),
        );
        expect(asset).toMatchObject({
          kind: sent.kind,
          contentType: sent.type,
          bytes: sent.bytes.length,
          originalBytes: sent.bytes.length,
        });
        expect(await target.as("viewer").listAssets(id)).toContainEqual(asset);
        // A backend that serves the file itself serves it as what it is. Supabase Storage sends no
        // `X-Content-Type-Options` on a public file, so `nosniff` is the export's job (its
        // `_headers`); the exact type and the bytes check are what stand between a file and a guess.
        if (asset.url.startsWith("http")) {
          const served = await fetch(asset.url);
          expect(served.headers.get("content-type")).toBe(sent.type);
          expect(new Uint8Array(await served.arrayBuffer())).toEqual(sent.bytes);
        }
      });

      it("refuses an HTML file named as a GIF, video or PDF with 415", async () => {
        for (const [name, type] of [
          ["a.gif", "image/gif"],
          ["a.mp4", "video/mp4"],
          ["a.webm", "video/webm"],
          ["a.pdf", "application/pdf"],
        ] as const) {
          const html = file("<html><script>alert(1)</script></html>", name, type);
          const error = await uploadFile(owner(), id, html).catch((e: unknown) => e);
          expect(error, name).toBeInstanceOf(UploadError);
          expect((error as UploadError).status).toBe(415);
        }
      });

      it.runIf(target.pipeline)("uploads a model and the pipeline makes it smaller", async () => {
        const model = await gridModel();
        const asset = await uploadFile(
          target.as("editor"),
          id,
          file(model, "grid.glb", "model/gltf-binary"),
        );
        expect(asset).toMatchObject({ kind: "model", originalBytes: model.length });
        expect(asset.bytes).toBeGreaterThan(0);
        expect(asset.bytes).toBeLessThan(model.length);
        expect(await target.as("viewer").listAssets(id)).toContainEqual(asset);
      });

      it.runIf(target.pipeline)("refuses a GLB the pipeline cannot read with 415", async () => {
        // The right header, nothing behind it.
        const broken = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
        const error = await uploadFile(
          owner(),
          id,
          file(broken, "broken.glb", "model/gltf-binary"),
        ).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(UploadError);
        expect((error as UploadError).status).toBe(415);
      });

      it("refuses a file whose bytes are not an accepted type, whatever its name says", async () => {
        const html = file("<html><script>alert(1)</script></html>", "photo.png", "image/png");
        const error = await uploadFile(owner(), id, html).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(UploadError);
        expect((error as UploadError).status).toBe(415);
      });
    });

    describe("forms", () => {
      it("accepts a submission from anyone, and a filled honeypot without complaint", async () => {
        await expect(
          target.as(null).submitForm(id, "contact", { email: "a@example.com" }),
        ).resolves.toBeUndefined();
        await expect(
          target.as(null).submitForm(id, "contact", { email: "b@x.y", [HONEYPOT_FIELD]: "spam" }),
        ).resolves.toBeUndefined();
      });

      it("refuses a nested or oversized submission with 422", async () => {
        const anonymous = target.as(null);
        await expect(
          anonymous.submitForm(id, "contact", { nested: { a: 1 } } as never),
        ).rejects.toBeInstanceOf(ValidationError);
        await expect(
          anonymous.submitForm(id, "contact", { text: "x".repeat(5001) }),
        ).rejects.toBeInstanceOf(ValidationError);
      });

      it.runIf(target.formLimit !== undefined)("rate-limits a client with 429", async () => {
        const anonymous = target.as(null);
        for (let i = 0; i < target.formLimit!; i++) {
          await anonymous.submitForm(id, "contact", { n: i });
        }
        const error = await anonymous.submitForm(id, "contact", {}).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(RateLimitError);
      });
    });

    describe("listing submissions", () => {
      const submit = (formId: string, data: Record<string, string | number>) =>
        target.as(null).submitForm(id, formId, data);

      it("lists stored submissions newest first, by form, without the honeypot", async () => {
        await submit("contact", { email: "first@example.com" });
        await submit("newsletter", { email: "second@example.com" });
        await submit("contact", { email: "bot@example.com", [HONEYPOT_FIELD]: "spam" });

        const all = await target.as("admin").listSubmissions(id);
        expect(all.nextCursor).toBeNull();
        expect(all.items.map((s) => [s.formId, s.data])).toEqual([
          ["newsletter", { email: "second@example.com" }],
          ["contact", { email: "first@example.com" }],
        ]);
        expect(all.items[0]!.id).not.toBe(all.items[1]!.id);
        expect(Date.parse(all.items[0]!.createdAt)).toBeGreaterThanOrEqual(
          Date.parse(all.items[1]!.createdAt),
        );

        const contact = await target.as("owner").listSubmissions(id, { formId: "contact" });
        expect(contact.items.map((s) => s.data)).toEqual([{ email: "first@example.com" }]);
        const none = await owner().listSubmissions(id, { formId: "missing" });
        expect(none).toEqual({ items: [], nextCursor: null });
      });

      it("refuses a bad form id or an unknown cursor with 422", async () => {
        await expect(owner().listSubmissions(id, { formId: "../x" })).rejects.toBeInstanceOf(
          ValidationError,
        );
        await expect(
          owner().listSubmissions(id, { cursor: "not-a-cursor" }),
        ).rejects.toBeInstanceOf(ValidationError);
        await expect(owner().listSubmissions("site_missing")).rejects.toBeInstanceOf(NotFoundError);
      });

      it.runIf(target.seedSubmissions !== undefined)(
        "pages 50 at a time with a cursor, no gaps or repeats",
        async () => {
          await target.seedSubmissions!("contact", 120);
          const first = await owner().listSubmissions(id);
          expect(first.items).toHaveLength(50);
          expect(first.nextCursor).toEqual(expect.any(String));
          const second = await owner().listSubmissions(id, { cursor: first.nextCursor! });
          expect(second.items).toHaveLength(50);
          // A submission that arrives between two pages must not shift the next one.
          await submit("contact", { n: 1000 });
          const third = await owner().listSubmissions(id, { cursor: second.nextCursor! });
          expect(third.items).toHaveLength(20);
          expect(third.nextCursor).toBeNull();
          const ids = [...first.items, ...second.items, ...third.items].map((s) => s.id);
          expect(new Set(ids).size).toBe(120);
          const numbers = [...first.items, ...second.items, ...third.items].map((s) => s.data.n);
          expect(numbers).toEqual(Array.from({ length: 120 }, (_, i) => 120 - i));
        },
      );
    });

    describe("members", () => {
      it("lists members and changes roles within the rules", async () => {
        const viewer = target.userId("viewer");
        const members = await owner().listMembers(id);
        for (const role of RoleSchema.options) {
          const member = members.find((m) => m.user.id === target.userId(role));
          expect(member?.role, `member ${target.userId(role)}`).toBe(role);
        }
        await target.as("admin").setRole(id, viewer, "editor");
        const changed = (await owner().listMembers(id)).find((m) => m.user.id === viewer);
        expect(changed?.role).toBe("editor");

        await expect(
          target.as("admin").setRole(id, target.userId("owner"), "viewer"),
        ).rejects.toBeInstanceOf(ForbiddenError);
        await expect(target.as("admin").setRole(id, viewer, "owner")).rejects.toBeInstanceOf(
          ForbiddenError,
        );
        await expect(owner().setRole(id, target.userId("owner"), "admin")).rejects.toBeInstanceOf(
          ValidationError,
        );
      });

      it("answers me() for each role and null when anonymous", async () => {
        for (const role of RoleSchema.options) {
          await expect(target.as(role).me()).resolves.toMatchObject({
            role,
            user: { id: target.userId(role) },
          });
        }
        await expect(target.as(null).me()).resolves.toBeNull();
      });
    });

    describe("the role matrix", () => {
      /** One call per operation that succeeds for an allowed caller. */
      const calls: Record<Operation, (p: SiteDataProvider) => Promise<unknown>> = {
        getPublishedSite: (p) => p.getPublishedSite(id),
        getDraft: (p) => p.getDraft(id),
        saveDraft: async (p) => {
          const { doc, etag } = await owner().getDraft(id);
          return p.saveDraft(id, doc, etag);
        },
        publish: (p) => p.publish(id),
        listVersions: (p) => p.listVersions(id),
        rollback: async (p) => p.rollback(id, (await owner().publish(id)).id),
        createUpload: (p) =>
          p.createUpload(id, { name: "a.png", contentType: "image/png", bytes: PNG.length }),
        completeUpload: async (p) => {
          const signed = await owner().createUpload(id, {
            name: "a.png",
            contentType: "image/png",
            bytes: PNG.length,
          });
          await owner().sendUpload(signed, file(PNG, "a.png", "image/png"));
          return p.completeUpload(id, signed.uploadId);
        },
        listAssets: (p) => p.listAssets(id),
        submitForm: (p) => p.submitForm(id, "contact", { email: "a@example.com" }),
        listSubmissions: (p) => p.listSubmissions(id),
        me: (p) => p.me(),
        listMembers: (p) => p.listMembers(id),
        setRole: (p) => p.setRole(id, target.userId("viewer"), "editor"),
      };
      const callers: (Role | null)[] = [null, ...RoleSchema.options];
      const cases = (Object.keys(ACCESS) as Operation[]).flatMap((op) =>
        callers.map((role) => [op, role ?? "anonymous", role] as const),
      );

      it.each(cases)("%s as %s", async (op, _, role) => {
        const run = calls[op](target.as(role));
        if (op === "me" && role === null) await expect(run).resolves.toBeNull();
        else if (allows(op, role !== null, role)) await run;
        else await expect(run).rejects.toBeInstanceOf(role ? ForbiddenError : UnauthorizedError);
      });
    });
  });
}

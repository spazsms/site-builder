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
  /** Form submissions one client may send before a 429. Omit when the target has no limit (in-process adapters). */
  formLimit?: number;
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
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
          bytes: PNG.length,
          originalBytes: PNG.length,
          contentType: "image/png",
        });
        expect(await target.as("viewer").listAssets(id)).toContainEqual(asset);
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

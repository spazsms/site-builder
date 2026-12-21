import { describe, expect, it } from "vitest";
import {
  ACCESS,
  FormSubmissionSchema,
  IdSchema,
  MAX_UPLOAD_BYTES,
  MemberSchema,
  ProblemSchema,
  RoleSchema,
  SignedUploadSchema,
  StoredAssetSchema,
  UploadIntentSchema,
  VersionSchema,
  allows,
  mayAssignRole,
} from "./index";
import type { Operation, Role } from "./index";

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe("schemas", () => {
  it("accepts safe ids only", () => {
    expect(ok(IdSchema, "site_blank-1")).toBe(true);
    for (const bad of ["", "../x", "a/b", "a b", "x".repeat(101)])
      expect(ok(IdSchema, bad)).toBe(false);
  });

  it("checks members and versions", () => {
    const user = { id: "u1", name: "Ada" };
    expect(ok(MemberSchema, { user, role: "editor" })).toBe(true);
    expect(ok(MemberSchema, { user, role: "root" })).toBe(false);
    const version = { id: "v1", createdAt: "2026-12-09T10:00:00.000Z", createdBy: user };
    expect(ok(VersionSchema, version)).toBe(true);
    expect(ok(VersionSchema, { ...version, createdAt: "yesterday" })).toBe(false);
    expect(ok(VersionSchema, { ...version, note: "x".repeat(501) })).toBe(false);
  });

  it("caps uploads at MAX_UPLOAD_BYTES", () => {
    const intent = { name: "a.glb", contentType: "model/gltf-binary", bytes: 10 };
    expect(ok(UploadIntentSchema, intent)).toBe(true);
    expect(ok(UploadIntentSchema, { ...intent, bytes: MAX_UPLOAD_BYTES + 1 })).toBe(false);
    expect(ok(UploadIntentSchema, { ...intent, bytes: 0 })).toBe(false);
    expect(ok(UploadIntentSchema, { ...intent, name: "" })).toBe(false);
  });

  it("describes a signed upload and a stored asset", () => {
    const at = "2026-12-09T10:00:00Z";
    expect(
      ok(SignedUploadSchema, {
        uploadId: "up1",
        url: "https://x.supabase.co/storage/v1/object/upload/sign/assets/a.glb?token=t",
        method: "PUT",
        headers: { "Content-Type": "model/gltf-binary" },
        expiresAt: at,
      }),
    ).toBe(true);
    const asset = {
      id: "a1",
      kind: "model",
      url: "/uploads/a.glb",
      bytes: 3,
      originalBytes: 9,
      contentType: "model/gltf-binary",
      createdAt: at,
    };
    expect(ok(StoredAssetSchema, asset)).toBe(true);
    for (const kind of ["image", "gif", "video", "pdf"]) {
      expect(ok(StoredAssetSchema, { ...asset, kind })).toBe(true);
    }
    expect(ok(StoredAssetSchema, { ...asset, kind: "audio" })).toBe(false);
    expect(ok(StoredAssetSchema, { ...asset, originalBytes: undefined })).toBe(false);
  });

  it("keeps form submissions flat and small", () => {
    expect(ok(FormSubmissionSchema, { email: "a@b.c", age: 3, consent: true })).toBe(true);
    expect(ok(FormSubmissionSchema, { nested: { a: 1 } })).toBe(false);
    expect(ok(FormSubmissionSchema, { text: "x".repeat(5001) })).toBe(false);
    const many = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`f${i}`, "x"]));
    expect(ok(FormSubmissionSchema, many)).toBe(false);
  });

  it("reads Problem Details with field errors and extensions", () => {
    const parsed = ProblemSchema.parse({
      title: "Invalid site document",
      status: 422,
      errors: [{ pointer: "/pages/0/path", detail: "Duplicate" }],
      traceId: "abc",
    });
    expect(parsed.type).toBe("about:blank");
    expect(parsed).toMatchObject({ traceId: "abc" });
    expect(ok(ProblemSchema, { title: "OK", status: 200 })).toBe(false);
  });
});

describe("access", () => {
  const roles = RoleSchema.options;
  const allowed = (op: Operation) => roles.filter((role) => allows(op, true, role));

  it("follows the REST table in docs/PLAN.md", () => {
    expect(allowed("getDraft")).toEqual(roles);
    expect(allowed("saveDraft")).toEqual(["owner", "admin", "editor"]);
    expect(allowed("createUpload")).toEqual(["owner", "admin", "editor"]);
    expect(allowed("publish")).toEqual(["owner", "admin"]);
    expect(allowed("rollback")).toEqual(["owner", "admin"]);
    expect(allowed("setRole")).toEqual(["owner", "admin"]);
  });

  it("lets anyone read published sites and submit forms, and no one else in anonymously", () => {
    const anonymous = (Object.keys(ACCESS) as Operation[]).filter((op) => allows(op, false, null));
    expect(anonymous.sort()).toEqual(["getPublishedSite", "submitForm"]);
    expect(allows("me", true, null)).toBe(true);
    expect(allows("getDraft", true, null)).toBe(false);
  });

  it("keeps owners out of an admin's reach", () => {
    const cases: [Role, Role, Role, boolean][] = [
      ["owner", "owner", "viewer", true],
      ["owner", "viewer", "owner", true],
      ["admin", "editor", "admin", true],
      ["admin", "owner", "viewer", false],
      ["admin", "viewer", "owner", false],
      ["editor", "viewer", "editor", false],
      ["viewer", "viewer", "editor", false],
    ];
    for (const [actor, from, to, expected] of cases) {
      expect(mayAssignRole(actor, from, to), `${actor}: ${from} -> ${to}`).toBe(expected);
    }
  });
});

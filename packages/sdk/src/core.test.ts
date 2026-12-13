import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HONEYPOT_FIELD } from "@site-builder/contract";
import type { Member } from "@site-builder/contract";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json";
import type { ProviderOptions } from "./core";
import { LOCAL_OWNER, createProvider } from "./core";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  createMemoryProvider,
} from "./index";
import { createMemoryStore } from "./memory";
import { createJsonFileProvider } from "./node";
import type { SiteDataProvider } from "./provider";

const id = blank.site.id;
const ada = { id: "ada", name: "Ada" };
const bob = { id: "bob", name: "Bob" };
const cy = { id: "cy", name: "Cy" };
const team: Member[] = [
  { user: ada, role: "owner" },
  { user: bob, role: "admin" },
  { user: cy, role: "editor" },
];

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "sdk-core-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const adapters: [string, (options?: ProviderOptions) => SiteDataProvider][] = [
  ["memory", (options) => createMemoryProvider([blank], options)],
  ["json-file", (options) => createJsonFileProvider({ dir, documents: [blank], ...options })],
];

describe.each(adapters)("%s adapter", (_, open) => {
  const renamed = async (provider: SiteDataProvider, name: string) => {
    const { doc, etag } = await provider.getDraft(id);
    await provider.saveDraft(id, { ...doc, site: { ...doc.site, name } }, etag);
  };

  it("publishes the draft as a new version, newest first", async () => {
    const provider = open();
    await expect(provider.listVersions(id)).resolves.toEqual([]);
    await renamed(provider, "First");
    const first = await provider.publish(id, "Launch");
    expect(first).toMatchObject({ note: "Launch", createdBy: { id: "local" } });
    expect(first.createdAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    await renamed(provider, "Second");
    const second = await provider.publish(id);
    expect(second).not.toHaveProperty("note");
    expect((await provider.getPublishedSite(id)).site.name).toBe("Second");
    expect((await provider.listVersions(id)).map((v) => v.id)).toEqual([second.id, first.id]);
    expect(await provider.listVersions(id)).not.toContainEqual(
      expect.objectContaining({ doc: expect.anything() as unknown }),
    );
  });

  it("refuses a note over 500 characters", async () => {
    await expect(open().publish(id, "x".repeat(501))).rejects.toBeInstanceOf(ValidationError);
  });

  it("rolls back to a version: published and draft both change, the old etag goes stale", async () => {
    const provider = open();
    await renamed(provider, "First");
    const first = await provider.publish(id);
    await renamed(provider, "Second");
    await provider.publish(id);
    const stale = await provider.getDraft(id);

    const back = await provider.rollback(id, first.id);
    expect(back.note).toBe(`Rollback to ${first.id}`);
    expect((await provider.getPublishedSite(id)).site.name).toBe("First");
    expect((await provider.getDraft(id)).doc.site.name).toBe("First");
    expect(await provider.listVersions(id)).toHaveLength(3);
    await expect(provider.saveDraft(id, stale.doc, stale.etag)).rejects.toBeInstanceOf(
      ConflictError,
    );
    await expect(provider.rollback(id, "nope")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("lists members and changes roles within the rules", async () => {
    const owner = open({ user: ada, members: team });
    await expect(owner.listMembers(id)).resolves.toEqual(team);
    await owner.setRole(id, "cy", "viewer");
    expect((await owner.listMembers(id)).find((m) => m.user.id === "cy")?.role).toBe("viewer");
    await expect(owner.setRole(id, "nobody", "viewer")).rejects.toBeInstanceOf(NotFoundError);
    await expect(owner.setRole(id, "ada", "admin")).rejects.toThrow(/at least one owner/);
    await expect(owner.setRole(id, "cy", "root" as never)).rejects.toBeInstanceOf(ValidationError);

    const admin = open({ user: bob, members: team });
    await admin.setRole(id, "cy", "admin");
    await expect(admin.setRole(id, "ada", "viewer")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(admin.setRole(id, "cy", "owner")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("enforces the role table", async () => {
    const editor = open({ user: cy, members: team });
    await renamed(editor, "Edited");
    await expect(editor.publish(id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(editor.listMembers(id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(editor.me()).resolves.toEqual({ user: cy, role: "editor" });

    const viewer = open({ user: cy, members: [{ user: cy, role: "viewer" }] });
    await expect(viewer.getDraft(id)).resolves.toBeTruthy();
    const { doc, etag } = await viewer.getDraft(id);
    await expect(viewer.saveDraft(id, doc, etag)).rejects.toBeInstanceOf(ForbiddenError);

    const anonymous = open({ user: null, members: team });
    await expect(anonymous.me()).resolves.toBeNull();
    await expect(anonymous.getDraft(id)).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(anonymous.getDraft("site_missing")).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(anonymous.getPublishedSite(id)).resolves.toBeTruthy();
    await expect(anonymous.submitForm(id, "contact", { email: "a@b.c" })).resolves.toBeUndefined();

    const stranger = open({ user: { id: "eve", name: "Eve" }, members: team });
    await expect(stranger.me()).resolves.toBeNull();
    await expect(stranger.getDraft(id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("validates form submissions", async () => {
    const provider = open({ user: null });
    await expect(provider.submitForm(id, "../x", {})).rejects.toBeInstanceOf(ValidationError);
    await expect(
      provider.submitForm(id, "contact", { nested: {} } as never),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(provider.submitForm("site_missing", "contact", {})).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe("form storage", () => {
  it("stores a submission without the honeypot and drops one that filled it", async () => {
    const { store } = createMemoryStore([blank]);
    const provider = createProvider(store, { user: null });
    await provider.submitForm(id, "contact", { email: "a@b.c", [HONEYPOT_FIELD]: "" });
    await provider.submitForm(id, "contact", {
      email: "bot@x.y",
      [HONEYPOT_FIELD]: "spam.example",
    });
    await expect(store.submissions(id)).resolves.toEqual([
      {
        id: expect.any(String) as string,
        formId: "contact",
        data: { email: "a@b.c" },
        createdAt: expect.any(String) as string,
      },
    ]);
  });

  it("lists submissions newest first, 50 a page, by form, for admins only", async () => {
    const { store } = createMemoryStore([blank]);
    const anonymous = createProvider(store, { user: null });
    for (let n = 1; n <= 120; n++) await anonymous.submitForm(id, n % 2 ? "a" : "b", { n });
    const admin = createProvider(store, { members: [{ user: LOCAL_OWNER, role: "admin" }] });

    const first = await admin.listSubmissions(id);
    expect(first.items.map((s) => s.data.n)).toEqual(Array.from({ length: 50 }, (_, i) => 120 - i));
    const second = await admin.listSubmissions(id, { cursor: first.nextCursor! });
    const third = await admin.listSubmissions(id, { cursor: second.nextCursor! });
    expect([second.items.length, third.items.length, third.nextCursor]).toEqual([50, 20, null]);

    const onlyA = await admin.listSubmissions(id, { formId: "a" });
    expect(onlyA.items).toHaveLength(50);
    expect(onlyA.items.every((s) => s.formId === "a")).toBe(true);
    expect(onlyA.items[0]!.data.n).toBe(119);

    await expect(admin.listSubmissions(id, { cursor: "nope" })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(admin.listSubmissions(id, { formId: "../x" })).rejects.toBeInstanceOf(
      ValidationError,
    );
    const editor = createProvider(store, { members: [{ user: LOCAL_OWNER, role: "editor" }] });
    await expect(editor.listSubmissions(id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(anonymous.listSubmissions(id)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("appends json-file submissions to <siteId>.submissions.jsonl and keeps versions on disk", async () => {
    const open = () => createJsonFileProvider({ dir, documents: [blank] });
    await open().submitForm(id, "contact", { email: "a@b.c" });
    await open().submitForm(id, "contact", { email: "d@e.f", [HONEYPOT_FIELD]: "x" });
    const lines = (await readFile(join(dir, `${id}.submissions.jsonl`), "utf8")).trim().split("\n");
    expect(lines.map((line) => (JSON.parse(line) as { data: unknown }).data)).toEqual([
      { email: "a@b.c" },
    ]);
    const page = await open().listSubmissions(id);
    expect(page.items.map((s) => s.data)).toEqual([{ email: "a@b.c" }]);

    const version = await open().publish(id);
    await expect(open().listVersions(id)).resolves.toEqual([version]);
  });
});

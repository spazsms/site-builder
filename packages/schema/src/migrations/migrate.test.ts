import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CURRENT_SCHEMA_VERSION } from "../site-document";
import { migrate } from "./index";

const demo: Record<string, unknown> = JSON.parse(
  readFileSync(join(import.meta.dirname, "../../../../templates/demo.json"), "utf8"),
) as Record<string, unknown>;

describe("migrate", () => {
  it("passes a current-version document through unchanged", () => {
    expect(migrate(demo)).toEqual(demo);
  });

  it.each([null, "doc", {}, { schemaVersion: 0 }, { schemaVersion: 1.5 }])(
    "rejects %j",
    (input) => {
      expect(() => migrate(input)).toThrow();
    },
  );

  it("rejects documents newer than this build", () => {
    expect(() => migrate({ ...demo, schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toThrow(/newer/);
  });

  it("validates after migrating", () => {
    expect(() => migrate({ ...demo, assets: undefined })).toThrow();
  });
  // Each migration added to MIGRATIONS gets its own test here: old fixture in, current doc out.

  it("1 to 2: an asset's original size is its size", () => {
    const v1 = structuredClone(demo) as { schemaVersion: number; assets: Record<string, object> };
    v1.schemaVersion = 1;
    for (const [id, asset] of Object.entries(v1.assets)) {
      v1.assets[id] = Object.fromEntries(
        Object.entries(asset).filter(([key]) => key !== "originalBytes"),
      );
    }
    v1.assets.ast_kestrel = { ...v1.assets.ast_kestrel, bytes: 175432 };

    const doc = migrate(v1);
    expect(doc.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(doc.assets.ast_kestrel).toMatchObject({ bytes: 175432, originalBytes: 175432 });
    expect(Object.values(doc.assets).every((a) => a.originalBytes === a.bytes)).toBe(true);
  });

  it("2 to 3: a document gains an empty list of modals and is otherwise equal", () => {
    const v2 = { ...structuredClone(demo), schemaVersion: 2 };
    delete (v2 as { modals?: unknown }).modals;
    expect(migrate(v2)).toEqual({ ...v2, schemaVersion: 3, modals: [] });
  });
});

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
});

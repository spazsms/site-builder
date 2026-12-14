import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { blocks } from "@site-builder/blocks";
import { describe, expect, it } from "vitest";
import { blockReference, thumbnailName, thumbnails } from "./blocks";
import { contractReference } from "./contract";
import { documentReference } from "./document";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const docs = (file: string) => resolve(root, "src/content/docs/reference", file);
const generating = process.env.DOCS_GENERATE === "1";

/** `npm run docs:generate` writes the file; every other run fails when it differs. */
function sync(file: string, content: string | Buffer) {
  if (generating) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  const stored = existsSync(file) ? readFileSync(file) : undefined;
  expect(stored?.equals(Buffer.from(content)), `${file} is stale: run npm run docs:generate`).toBe(
    true,
  );
}

describe("generated reference pages", () => {
  it("block reference", () => sync(docs("blocks.md"), blockReference()));

  it("contract reference", () =>
    sync(
      docs("contract.md"),
      contractReference(new URL("../../../../packages/contract/openapi.yaml", import.meta.url)),
    ));

  it("site document reference", () => sync(docs("site-document.md"), documentReference()));

  it("block thumbnails", () => {
    for (const { type } of blocks) {
      const source = thumbnails[type];
      expect(source, `${type} has no thumbnail`).toBeDefined();
      sync(
        resolve(root, "public/blocks", thumbnailName(type)),
        readFileSync(fileURLToPath(new URL(source ?? "", "file:///"))),
      );
    }
  });

  it("the block reference lists every registered block, once", () => {
    const page = blockReference();
    for (const { type } of blocks) {
      expect(
        page.match(new RegExp(`Section type \`${type.replace(".", "\\.")}\``, "g")),
      ).toHaveLength(1);
      expect(page).toContain(`/blocks/${thumbnailName(type)}`);
    }
  });
});

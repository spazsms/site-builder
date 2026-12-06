import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { blocks } from "@site-builder/blocks";
import { thumbnails } from "@site-builder/blocks/thumbnails";

describe("block thumbnails", () => {
  it("has one for every registered block, and no others", () => {
    expect(Object.keys(thumbnails).sort()).toEqual(blocks.map((block) => block.type).sort());
  });

  it.each(blocks.map((block) => block.type))("%s has a real WebP file", async (type) => {
    const file = path.join(
      import.meta.dirname,
      "../../../../packages/blocks",
      type.replace(".", "-"),
      "thumbnail.webp",
    );
    const bytes = await readFile(file);
    expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
    // A blank capture compresses to under 750 bytes: the script must not commit one.
    expect(bytes.length).toBeGreaterThan(750);
    expect(bytes.length).toBeLessThan(50_000);
    expect(thumbnails[type]).toMatch(/thumbnail\.webp/);
  });
});

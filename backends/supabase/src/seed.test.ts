import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import blank from "../../../templates/blank.json" with { type: "json" };

it("seeds templates/blank.json as the local site", () => {
  const seed = readFileSync(join(import.meta.dirname, "../supabase/seed.sql"), "utf8");
  const docs = [...seed.matchAll(/\$blank\$(.*?)\$blank\$/gs)].map(
    (m) => JSON.parse(m[1]!) as unknown,
  );
  expect(docs).toEqual([blank, blank]);
});

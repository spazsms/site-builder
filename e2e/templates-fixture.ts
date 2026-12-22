// Every template of the studio's library, each on a page of its own, for canvas-templates.spec.ts.
import { runnerImport } from "vite";
import type { SiteDocument } from "../packages/schema/src/index.ts";
import { canvasSite } from "../packages/schema/testing/canvas.ts";

export async function templatesFixture(): Promise<SiteDocument> {
  const { module } = await runnerImport<typeof import("../packages/canvas/src/templates.ts")>(
    "./packages/canvas/src/templates.ts",
    { configFile: false, logLevel: "error" },
  );
  let n = 0;
  const pages = module.TEMPLATES.map(({ id, name }) => ({
    id,
    path: `/${id}`,
    seo: { title: name, description: "" },
    sections: [],
    canvas: { w: 960, h: 1200, shapes: module.templateShapes(id, 960, () => `t${n++}`) },
  }));
  const home = { ...pages[0]!, id: "home", path: "/" };
  return { ...canvasSite(), pages: [home, ...pages.slice(1)], modals: [], assets: {} };
}

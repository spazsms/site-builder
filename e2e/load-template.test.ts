import { optimiseFile } from "@site-builder/asset-pipeline";
import { createMemoryProvider } from "@site-builder/sdk";
import { SiteDocumentSchema } from "@site-builder/schema";
import { canvasSite } from "@site-builder/schema/testing/canvas";
import { describe, expect, it } from "vitest";
import blank from "../templates/blank.json" with { type: "json" };
import { loadTemplate, TemplateError } from "./load-template.ts";
import { readTemplate, SITE } from "./templates.ts";

const fresh = () => createMemoryProvider([blank], { optimise: optimiseFile });

describe("loadTemplate", () => {
  it("uploads every asset and saves a draft that points at the stored files", async () => {
    const provider = fresh();
    const result = await loadTemplate(provider, { siteId: SITE, template: "demo" });
    const template = readTemplate("demo");
    expect(result.assets).toBe(Object.keys(template.assets).length);

    const { doc } = await provider.getDraft(SITE);
    expect(() => SiteDocumentSchema.parse(doc)).not.toThrow();
    expect(doc.pages.map((page) => page.path)).toEqual(template.pages.map((page) => page.path));
    expect(doc.site.id).toBe(SITE);

    // The memory backend stores uploads under its own urls: nothing still points at public/assets.
    const stored = await provider.listAssets(SITE);
    expect(stored).toHaveLength(Object.keys(template.assets).length + 1); // the model's poster
    const urls = Object.values(doc.assets).flatMap((a) => [a.url, a.poster ?? a.url]);
    expect(urls.every((url) => !url.startsWith("/assets/"))).toBe(true);
    expect(urls.every((url) => stored.some((s) => s.url === url))).toBe(true);
    // Licences survive; sizes are the stored file's.
    for (const [id, asset] of Object.entries(doc.assets)) {
      expect(asset.license, id).toBe(template.assets[id]!.license);
      expect(asset.bytes, id).toBe(stored.find((s) => s.url === asset.url)!.bytes);
    }
  });

  it("refuses a draft that has shapes or modals", async () => {
    const { pages, modals } = canvasSite();
    for (const part of [{ pages }, { modals }]) {
      const provider = fresh();
      const { doc, etag } = await provider.getDraft(SITE);
      await provider.saveDraft(SITE, { ...doc, ...part }, etag);
      await expect(loadTemplate(provider, { siteId: SITE, template: "demo" })).rejects.toThrow(
        TemplateError,
      );
    }
  });

  it("refuses a draft that has sections, unless forced", async () => {
    const provider = fresh();
    await loadTemplate(provider, { siteId: SITE, template: "demo" });
    await expect(loadTemplate(provider, { siteId: SITE, template: "demo" })).rejects.toThrow(
      TemplateError,
    );
    const again = await loadTemplate(provider, { siteId: SITE, template: "demo", force: true });
    expect(again.assets).toBeGreaterThan(0);
  });

  it("loads the empty template into an empty draft", async () => {
    const provider = fresh();
    expect(await loadTemplate(provider, { siteId: SITE, template: "blank" })).toEqual({
      sections: 0,
      assets: 0,
    });
  });
});

import { migrate } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import demo from "../../../templates/demo.json";
import { bundleAssets } from "./bundle-assets";

describe("bundleAssets", () => {
  it("points every asset and poster into the export and lists their sources", () => {
    const doc = migrate(demo);
    doc.assets.ast_upload = {
      kind: "image",
      url: "https://abc.supabase.co/storage/v1/object/public/assets/site/x.PNG?v=2",
      bytes: 10,
      originalBytes: 10,
    };

    const bundled = bundleAssets(doc);

    expect(bundled.doc.assets.ast_kestrel).toMatchObject({
      url: "/assets/ast_kestrel.glb",
      poster: "/assets/ast_kestrel.poster.jpg",
      bytes: doc.assets.ast_kestrel!.bytes,
      license: "CC0",
    });
    expect(bundled.doc.assets.ast_sky!.url).toBe("/assets/ast_sky.svg");
    expect(bundled.doc.assets.ast_sky).not.toHaveProperty("poster");
    expect(bundled.doc.assets.ast_upload!.url).toBe("/assets/ast_upload.png");
    expect(bundled.files).toContainEqual({
      name: "ast_kestrel.poster.jpg",
      source: "/assets/kestrel-poster.jpg",
    });
    expect(bundled.files).toContainEqual({
      name: "ast_upload.png",
      source: doc.assets.ast_upload.url,
    });
    expect(bundled.files).toHaveLength(6);
    // The rest of the document is untouched, and still valid.
    expect(bundled.doc.pages).toBe(doc.pages);
    expect(() => migrate(bundled.doc)).not.toThrow();
    expect(doc.assets.ast_sky!.url).toBe("/assets/parallax-far.svg");
  });
});

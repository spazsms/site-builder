// Writes a starter template into a site's draft through the SDK (`npm run template`), so every
// adapter takes the same path a person does in the studio: uploads first, then one saveDraft.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { uploadFile } from "@site-builder/sdk";
import type { SiteDataProvider } from "@site-builder/sdk";
import { readTemplate } from "./templates.ts";

/** Root-relative asset urls in a template are files of the site's public folder. */
export const PUBLIC_DIR = path.resolve(import.meta.dirname, "../apps/site/public");

const TYPES: Record<string, string> = {
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

export class TemplateError extends Error {}

/** A template url as a file of the public folder; `..` cannot climb out of it. */
export const publicFile = (url: string) =>
  path.join(
    PUBLIC_DIR,
    path.posix.resolve("/", decodeURIComponent(new URL(url, "http://x").pathname)),
  );

async function upload(provider: SiteDataProvider, siteId: string, url: string) {
  const file = publicFile(url);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new TemplateError(`Cannot upload ${url}: unknown file type`);
  const bytes = await readFile(file).catch(() => {
    throw new TemplateError(`Template asset ${url} is not in apps/site/public`);
  });
  return uploadFile(
    provider,
    siteId,
    new File([new Uint8Array(bytes)], path.basename(file), { type }),
  );
}

/**
 * Loads `templates/<template>.json` into the draft of `siteId`. Each asset file (and a model's
 * poster) goes through `createUpload`, `sendUpload` and `completeUpload`, so the backend's checks
 * and the asset pipeline run, and the document points at the stored files. A draft that already has
 * sections, shapes, modals or assets is left alone unless `force` is set.
 */
export async function loadTemplate(
  provider: SiteDataProvider,
  options: { siteId: string; template: string; force?: boolean },
): Promise<{ sections: number; assets: number }> {
  const { siteId, template, force } = options;
  const { doc: current, etag } = await provider.getDraft(siteId);
  const used =
    Object.keys(current.assets).length > 0 ||
    current.modals.length > 0 ||
    current.pages.some((page) => page.sections.length > 0 || (page.canvas?.shapes.length ?? 0) > 0);
  if (used && !force) {
    throw new TemplateError(
      `The draft of ${siteId} is not empty. Pass --force to replace it with ${template}.`,
    );
  }

  const doc = readTemplate(template);
  const assets: typeof doc.assets = {};
  for (const [id, asset] of Object.entries(doc.assets)) {
    const stored = await upload(provider, siteId, asset.url);
    const poster = asset.poster ? (await upload(provider, siteId, asset.poster)).url : undefined;
    assets[id] = {
      ...asset,
      url: stored.url,
      bytes: stored.bytes,
      originalBytes: stored.originalBytes,
      ...(poster && { poster }),
    };
  }
  const site = { ...doc.site, id: siteId, workspaceId: current.site.workspaceId };
  await provider.saveDraft(
    siteId,
    { ...doc, site, assets } as Parameters<typeof provider.saveDraft>[1],
    etag,
  );
  return {
    sections: doc.pages.reduce((n, page) => n + page.sections.length, 0),
    assets: Object.keys(assets).length,
  };
}

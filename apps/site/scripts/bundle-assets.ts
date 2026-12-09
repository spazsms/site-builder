import type { SiteDocument } from "@site-builder/schema";
import path from "node:path";

/** Where an export keeps the files its document uses, under the site root. */
export const EXPORT_ASSETS = "/assets";

export interface BundledFile {
  /** File name inside the export's assets folder. */
  name: string;
  /** The URL it was read from. */
  source: string;
}

/**
 * The document with every asset and poster URL pointing into the export (`/assets/<id>.<ext>`,
 * posters `/assets/<id>.poster.<ext>`), and the files to copy there. Names come from asset ids,
 * which are unique, so two assets never share a file.
 */
export function bundleAssets(doc: SiteDocument): { doc: SiteDocument; files: BundledFile[] } {
  const files: BundledFile[] = [];
  const local = (source: string, stem: string) => {
    const name = `${stem}${path.posix.extname(new URL(source, "http://x").pathname).toLowerCase()}`;
    files.push({ name, source });
    return `${EXPORT_ASSETS}/${name}`;
  };
  const assets = Object.fromEntries(
    Object.entries(doc.assets).map(([id, asset]) => [
      id,
      {
        ...asset,
        url: local(asset.url, id),
        ...(asset.poster && { poster: local(asset.poster, `${id}.poster`) }),
      },
    ]),
  );
  return { doc: { ...doc, assets }, files };
}

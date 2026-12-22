import { AssetSchema, type Asset, type SiteDocument } from "@site-builder/schema";

/** The model budget from docs/PLAN.md. Over it is a warning, not a refusal. */
export const MODEL_BUDGET_BYTES = 5_000_000;

export const formatBytes = (bytes: number) =>
  bytes < 1000
    ? `${bytes} B`
    : bytes < 1_000_000
      ? `${Math.round(bytes / 1000)} KB`
      : `${(bytes / 1_000_000).toFixed(1)} MB`;

/**
 * What a file weighs: both sizes when the asset pipeline made it smaller ("3.4 MB → 1.2 MB after
 * optimisation", as in the design), else the one size.
 */
export const sizeText = (asset: Asset) =>
  asset.originalBytes > asset.bytes
    ? `${formatBytes(asset.originalBytes)} → ${formatBytes(asset.bytes)} after optimisation`
    : formatBytes(asset.bytes);

/** The budget is for what visitors download: the optimised size. */
export const overBudget = (asset: Asset) =>
  asset.kind === "model" && asset.bytes > MODEL_BUDGET_BYTES;

/** The file name at the end of the url, for display. */
export const assetName = (asset: Asset) => {
  const last = asset.url.split("/").pop() ?? asset.url;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

export const newAssetId = () => `ast_${crypto.randomUUID().slice(0, 8)}`;

export const addAsset = (doc: SiteDocument, id: string, asset: Asset) => {
  // An upload answers with more than the document holds (`id`, `contentType`, `createdAt`), and
  // Supabase refuses a document with those.
  doc.assets[id] = AssetSchema.parse(asset);
};

/** Sets a model's poster, the image shown where WebGL is not available. */
export const setAssetPoster = (doc: SiteDocument, id: string, url: string) => {
  const asset = doc.assets[id];
  if (asset) asset.poster = url;
};

/** Sets where a file came from and what it may be used for; an empty text removes it. */
export const setAssetLicense = (doc: SiteDocument, id: string, license: string) => {
  const asset = doc.assets[id];
  if (!asset) return;
  if (license) asset.license = license;
  else delete asset.license;
};

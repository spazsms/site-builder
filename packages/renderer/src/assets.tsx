import type { Asset, SiteDocument } from "@site-builder/schema";
import { createContext, useContext, type ReactNode } from "react";

const AssetContext = createContext<SiteDocument["assets"]>({});

export function AssetProvider({
  assets,
  children,
}: {
  assets: SiteDocument["assets"];
  children: ReactNode;
}) {
  return <AssetContext value={assets}>{children}</AssetContext>;
}

/** Looks up an asset by the id a block's props refer to. */
export function useAsset(assetId: string): Asset | undefined {
  const assets = useContext(AssetContext);
  return Object.hasOwn(assets, assetId) ? assets[assetId] : undefined;
}

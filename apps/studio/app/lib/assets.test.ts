import type { SiteDocument } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import blank from "../../../../templates/blank.json";
import {
  addAsset,
  assetName,
  formatBytes,
  MODEL_BUDGET_BYTES,
  newAssetId,
  overBudget,
  setAssetPoster,
} from "./assets";

describe("assets", () => {
  it("formats sizes", () => {
    expect([formatBytes(900), formatBytes(175_432), formatBytes(3_400_000)]).toEqual([
      "900 B",
      "175 KB",
      "3.4 MB",
    ]);
  });

  it("warns only for a model over the 5 MB budget", () => {
    const model = {
      kind: "model" as const,
      url: "/a.glb",
      bytes: MODEL_BUDGET_BYTES,
      originalBytes: MODEL_BUDGET_BYTES,
    };
    expect(overBudget(model)).toBe(false);
    expect(overBudget({ ...model, bytes: MODEL_BUDGET_BYTES + 1 })).toBe(true);
    expect(
      overBudget({ kind: "image", url: "/a.png", bytes: 9_000_000, originalBytes: 9_000_000 }),
    ).toBe(false);
  });

  it("names an asset from its url", () => {
    expect(
      assetName({ kind: "model", url: "/uploads/ab12-my%20drone.glb", bytes: 1, originalBytes: 1 }),
    ).toBe("ab12-my drone.glb");
  });

  it("adds an asset and sets a poster on it", () => {
    const doc = structuredClone(blank) as unknown as SiteDocument;
    const id = newAssetId();
    expect(id).toMatch(/^ast_[0-9a-f]{8}$/);
    const stored = { kind: "model" as const, url: "/uploads/x.glb", bytes: 10, originalBytes: 10 };
    addAsset(doc, id, { ...stored, id: "stored", createdAt: "2026-12-22" } as typeof stored);
    expect(doc.assets[id]).toEqual(stored);
    setAssetPoster(doc, id, "/uploads/p.png");
    setAssetPoster(doc, "ast_missing", "/uploads/p.png");
    expect(doc.assets[id]).toEqual({
      kind: "model",
      url: "/uploads/x.glb",
      bytes: 10,
      originalBytes: 10,
      poster: "/uploads/p.png",
    });
  });
});

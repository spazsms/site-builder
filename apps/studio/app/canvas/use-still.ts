import { useUploadAsset } from "@site-builder/sdk/react";
import { useCallback } from "react";
import { SITE_ID } from "../lib/data";

/** As big as the biggest object is likely to be drawn, and no bigger: it is only a stand-in. */
const SIZE = 800;

/**
 * Takes a still picture of a model and uploads it: what the page shows where the 3D does not run.
 * Resolves with nothing when it cannot (no WebGL, a model that cannot be read); the model is then
 * placed without one.
 */
export function useStill() {
  const { mutateAsync } = useUploadAsset(SITE_ID);
  return useCallback(
    async (model: File | string) => {
      const url = typeof model === "string" ? model : URL.createObjectURL(model);
      try {
        // Loaded on demand: three.js is not part of the editor until a model is placed.
        const { renderStill } = await import("@site-builder/three-kit/still");
        const blob = await renderStill(url, SIZE, SIZE);
        const stored = await mutateAsync(new File([blob], "still.webp", { type: "image/webp" }));
        return stored.kind === "image" ? stored : undefined;
      } catch (error) {
        console.warn("The still picture could not be taken", error);
        return undefined;
      } finally {
        if (typeof model !== "string") URL.revokeObjectURL(url);
      }
    },
    [mutateAsync],
  );
}

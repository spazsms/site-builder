import { MAX_UPLOAD_BYTES } from "@site-builder/sdk";
import { useUploadAsset } from "@site-builder/sdk/react";
import { useCallback } from "react";
import { SITE_ID } from "../lib/data";
import { useEditor } from "../lib/editor-store";
import { uploadable } from "../lib/model-files";
import { placeUpload } from "./place-upload";
import { useStill } from "./use-still";
import type { Point } from "./shapes";

/**
 * Files dropped on the page: each is uploaded (the backend decides what it is from its bytes, and
 * refuses what the site does not take), then the asset and its item are added in one edit, so one
 * undo takes the file off the page again. `onFail` gets the reason, in words for a person.
 */
export function useFileDrop({
  pageId,
  snapOn,
  onPlaced,
  onFail,
}: {
  pageId: string;
  snapOn: boolean;
  onPlaced: (shapeId: string, itemId: string) => void;
  onFail: (reason: string) => void;
}) {
  const edit = useEditor((s) => s.edit);
  const upload = useUploadAsset(SITE_ID);
  const { mutateAsync } = upload;
  const takeStill = useStill();
  const drop = useCallback(
    async (files: File[], at: Point) => {
      // One file at a time, each a little below the last: a drop of several does not pile up.
      let place = at;
      let ready: File[];
      try {
        ready = await uploadable(files);
      } catch (failure) {
        onFail(failure instanceof Error ? failure.message : "The model could not be read.");
        return;
      }
      for (const file of ready) {
        if (file.size > MAX_UPLOAD_BYTES) {
          onFail(`${file.name} is over ${MAX_UPLOAD_BYTES / 1_000_000} MB.`);
          continue;
        }
        try {
          const stored = await mutateAsync(file);
          const still = stored.kind === "model" ? await takeStill(file) : undefined;
          let placed: { shapeId: string; itemId: string } | null = null;
          edit(
            (doc) => {
              placed = placeUpload(doc, pageId, stored, place, snapOn, still);
            },
            undefined,
            "media",
          );
          const result = placed as { shapeId: string; itemId: string } | null;
          if (result) onPlaced(result.shapeId, result.itemId);
          else onFail(`${file.name} is not a file that a page can show.`);
          place = { x: place.x, y: place.y + 48 };
        } catch (failure) {
          onFail(
            failure instanceof Error ? failure.message : `${file.name} could not be uploaded.`,
          );
        }
      }
    },
    [mutateAsync, takeStill, edit, pageId, snapOn, onPlaced, onFail],
  );
  return { drop, uploading: upload.isPending };
}

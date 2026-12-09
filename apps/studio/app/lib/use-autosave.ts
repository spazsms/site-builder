import { ConflictError } from "@site-builder/sdk";
import type { SiteDataProvider } from "@site-builder/sdk";
import { siteKeys, useDraft, useRefreshDraft, useSaveDraft } from "@site-builder/sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor } from "./editor-store";

export type SaveStatus = "saved" | "unsaved" | "saving" | "conflict" | "error";

export const AUTOSAVE_MS = 3000;

/** How `flush` ended: saved (or nothing to save), a stale etag (the conflict dialog opens), or another failure. */
export type FlushResult = "saved" | "conflict" | "error";

type Draft = Awaited<ReturnType<SiteDataProvider["getDraft"]>>;

/**
 * Saves the open document a few seconds after the last edit, with the etag of the last save.
 * "Unsaved" is derived: the store's document is not the one in the query cache. A stale etag stops
 * autosave until the user picks `reload` (take the server's copy) or `keepMine` (save over it).
 */
export function useAutosave(siteId: string, delay = AUTOSAVE_MS) {
  const doc = useEditor((s) => s.doc);
  const draft = useDraft(siteId).data;
  const save = useSaveDraft(siteId);
  const refresh = useRefreshDraft(siteId);
  const [conflict, setConflict] = useState(false);
  // The document whose save failed, so one failure does not loop; the next edit tries again.
  const [failed, setFailed] = useState<unknown>(null);
  const { mutateAsync } = save;
  const client = useQueryClient();
  // Saves run one after another, so a flush never races the timer's save with the same etag.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const dirty = !!doc && !!draft && doc !== draft.doc;
  const retry = dirty && !conflict && !save.isPending && failed !== doc;

  /** Saves the store's current document with the cached etag, after any save already running. */
  const flush = useCallback((): Promise<FlushResult> => {
    const next = queue.current.then(async (): Promise<FlushResult> => {
      const current = useEditor.getState().doc;
      const cached = client.getQueryData<Draft>(siteKeys.draft(siteId));
      if (!current || !cached || current === cached.doc) return "saved";
      try {
        await mutateAsync({ doc: current, etag: cached.etag });
        setFailed(null);
        return "saved";
      } catch (error) {
        if (error instanceof ConflictError) {
          setConflict(true);
          return "conflict";
        }
        setFailed(current);
        return "error";
      }
    });
    queue.current = next;
    return next;
  }, [client, siteId, mutateAsync]);

  useEffect(() => {
    if (!retry) return;
    const timer = setTimeout(() => void flush(), delay);
    return () => clearTimeout(timer);
  }, [retry, doc, delay, flush]);

  // The browser's own prompt: there is no custom text any more, only the need to ask.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // A failed resolve (offline, or another save got in first) leaves the conflict open to try again.
  const [resolveFailed, setResolveFailed] = useState(false);
  const resolve = useCallback(
    async (
      apply: (latest: Awaited<ReturnType<typeof refresh.mutateAsync>>) => Promise<void> | void,
    ) => {
      setResolveFailed(false);
      try {
        await apply(await refresh.mutateAsync());
        setConflict(false);
      } catch {
        setResolveFailed(true);
      }
    },
    [refresh],
  );

  const reload = useCallback(
    () => resolve((latest) => useEditor.getState().open(latest.doc)),
    [resolve],
  );

  const keepMine = useCallback(
    () =>
      resolve(async (latest) => {
        const current = useEditor.getState().doc;
        if (current) await save.mutateAsync({ doc: current, etag: latest.etag });
      }),
    [resolve, save],
  );

  const status: SaveStatus = conflict
    ? "conflict"
    : save.isPending
      ? "saving"
      : failed === doc && dirty
        ? "error"
        : dirty
          ? "unsaved"
          : "saved";
  return {
    status,
    flush: useCallback(
      (): Promise<FlushResult> => (conflict ? Promise.resolve("conflict") : flush()),
      [conflict, flush],
    ),
    reload,
    keepMine,
    resolving: refresh.isPending || save.isPending,
    resolveFailed,
  };
}

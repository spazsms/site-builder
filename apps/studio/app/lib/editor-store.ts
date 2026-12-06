import type { SiteDocument } from "@site-builder/schema";
import { temporal } from "zundo";
import { create, useStore } from "zustand";
import { immer } from "zustand/middleware/immer";

/** What is selected, once, for the whole studio: tree, preview, scrubber and inspector all read this. */
export interface Selection {
  pageId: string | null;
  sectionId: string | null;
  /** Index into the selected section's viewpoints (stations, route points or milestones). */
  viewpoint: number | null;
}

interface EditorState {
  /** The open document: the editing copy of the draft. Only `edit`, `undo` and `redo` change it. */
  doc: SiteDocument | null;
  selection: Selection;
  /** Loads a document and starts a fresh history. */
  open: (doc: SiteDocument) => void;
  /** Applies a change to the document as one undo step. */
  edit: (recipe: (doc: SiteDocument) => void) => void;
  undo: () => void;
  redo: () => void;
  selectPage: (pageId: string) => void;
  selectSection: (sectionId: string | null) => void;
  selectViewpoint: (index: number | null) => void;
}

const NOTHING: Selection = { pageId: null, sectionId: null, viewpoint: null };

/** Keeps the selection pointing at things that exist, after an edit, undo or redo removed some. */
function reconcile(state: Pick<EditorState, "doc" | "selection">) {
  const { doc, selection } = state;
  if (!doc) {
    state.selection = { ...NOTHING };
    return;
  }
  const page = doc.pages.find((p) => p.id === selection.pageId) ?? doc.pages[0]!;
  if (page.id !== selection.pageId) {
    selection.pageId = page.id;
    selection.sectionId = null;
    selection.viewpoint = null;
  }
  if (selection.sectionId && !page.sections.some((s) => s.id === selection.sectionId)) {
    selection.sectionId = null;
    selection.viewpoint = null;
  }
}

// shortcut: every edit is its own undo step, so typing in a field makes one step per change.
// Coalesce with zundo's `handleSet` when the field controls arrive (step 15).
export const useEditor = create<EditorState>()(
  temporal(
    immer((set) => ({
      doc: null,
      selection: { ...NOTHING },
      open(doc) {
        set((state) => {
          state.doc = doc;
          state.selection = { ...NOTHING };
          reconcile(state);
        });
        useEditor.temporal.getState().clear();
      },
      edit(recipe) {
        set((state) => {
          if (!state.doc) return;
          recipe(state.doc);
          reconcile(state);
        });
      },
      undo() {
        useEditor.temporal.getState().undo();
        set(reconcile);
      },
      redo() {
        useEditor.temporal.getState().redo();
        set(reconcile);
      },
      selectPage(pageId) {
        set((state) => {
          if (!state.doc?.pages.some((p) => p.id === pageId)) return;
          state.selection = { pageId, sectionId: null, viewpoint: null };
        });
      },
      selectSection(sectionId) {
        set((state) => {
          const page = state.doc?.pages.find((p) => p.id === state.selection.pageId);
          if (sectionId !== null && !page?.sections.some((s) => s.id === sectionId)) return;
          state.selection.sectionId = sectionId;
          state.selection.viewpoint = null;
        });
      },
      selectViewpoint(index) {
        set((state) => {
          if (
            index !== null &&
            (state.selection.sectionId === null || !Number.isInteger(index) || index < 0)
          ) {
            return;
          }
          state.selection.viewpoint = index;
        });
      },
    })),
    {
      // History holds the document only: selecting something is not an undo step.
      partialize: (state) => ({ doc: state.doc }),
      equality: (past, current) => past.doc === current.doc,
      limit: 100,
    },
  ),
);

export const useCanUndo = () => useStore(useEditor.temporal, (s) => s.pastStates.length > 0);
export const useCanRedo = () => useStore(useEditor.temporal, (s) => s.futureStates.length > 0);

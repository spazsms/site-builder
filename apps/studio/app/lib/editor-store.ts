import type { SiteDocument } from "@site-builder/schema";
import type { Role } from "@site-builder/sdk";
import { temporal } from "zundo";
import { create, useStore } from "zustand";
import { immer } from "zustand/middleware/immer";
import { can, type Permission } from "./permissions";

/** What is selected, once, for the whole studio: tree, preview, scrubber and inspector all read this. */
export interface Selection {
  pageId: string | null;
  /** The open modal. Its page stays selected: it is the page that was open when the modal was chosen. */
  modalId: string | null;
  sectionId: string | null;
  /** Index into the selected section's viewpoints (stations, route points or milestones). */
  viewpoint: number | null;
  /** The selected shape of a canvas page. */
  shapeId: string | null;
  /** The selected item, in the selected shape. */
  itemId: string | null;
}

interface EditorState {
  /** The open document: the editing copy of the draft. Only `edit`, `undo` and `redo` change it. */
  doc: SiteDocument | null;
  selection: Selection;
  /** The signed-in user's role. With none, or one that lacks the permission, an edit does nothing. */
  role: Role | null;
  setRole: (role: Role | null) => void;
  /** Loads a document and starts a fresh history. */
  open: (doc: SiteDocument) => void;
  /**
   * Applies a change to the document as one undo step. Edits with the same `group` less than a
   * second apart (typing in one field) share a step. Refused unless the role holds `permission`.
   */
  edit: (recipe: (doc: SiteDocument) => void, group?: string, permission?: Permission) => void;
  undo: () => void;
  redo: () => void;
  selectPage: (pageId: string) => void;
  /** Opens a modal for editing. */
  selectModal: (modalId: string) => void;
  selectSection: (sectionId: string | null) => void;
  selectViewpoint: (index: number | null) => void;
  selectShape: (shapeId: string | null) => void;
  /** Selects an item and the shape that holds it. */
  selectItem: (shapeId: string, itemId: string) => void;
}

const NOTHING: Selection = {
  pageId: null,
  modalId: null,
  sectionId: null,
  viewpoint: null,
  shapeId: null,
  itemId: null,
};

/** The frame being edited: the open modal's, else the open page's. */
const openFrame = (doc: SiteDocument, selection: Selection) =>
  (selection.modalId ? doc.modals.find((m) => m.id === selection.modalId)?.frame : undefined) ??
  doc.pages.find((p) => p.id === selection.pageId)?.canvas;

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
    selection.shapeId = null;
    selection.modalId = null;
  }
  if (selection.modalId && !doc.modals.some((m) => m.id === selection.modalId)) {
    selection.modalId = null;
    selection.shapeId = null;
  }
  const frame = openFrame(doc, selection);
  if (selection.shapeId && !frame?.shapes.some((s) => s.id === selection.shapeId)) {
    selection.shapeId = null;
  }
  const held = frame?.shapes.find((s) => s.id === selection.shapeId);
  if (selection.itemId && !held?.items.some((item) => item.id === selection.itemId)) {
    selection.itemId = null;
  }
  if (selection.sectionId && !page.sections.some((s) => s.id === selection.sectionId)) {
    selection.sectionId = null;
    selection.viewpoint = null;
  }
}

const COALESCE_MS = 1000;
/** The last grouped edit, so a burst of typing in one field becomes one undo step. */
let lastGroup: { group: string; at: number } | null = null;

export const useEditor = create<EditorState>()(
  temporal(
    immer((set) => ({
      doc: null,
      selection: { ...NOTHING },
      role: null,
      setRole(role) {
        set((state) => {
          state.role = role;
        });
      },
      open(doc) {
        set((state) => {
          state.doc = doc;
          state.selection = { ...NOTHING };
          reconcile(state);
        });
        lastGroup = null;
        useEditor.temporal.getState().clear();
      },
      edit(recipe, group, permission = "edit") {
        if (!can(useEditor.getState().role, permission)) return;
        const now = Date.now();
        const merge =
          group !== undefined && lastGroup?.group === group && now - lastGroup.at < COALESCE_MS;
        lastGroup = group === undefined ? null : { group, at: now };
        const history = useEditor.temporal.getState();
        // Not recording keeps the step the burst began with: undo returns to before the first key.
        if (merge) history.pause();
        set((state) => {
          if (!state.doc) return;
          recipe(state.doc);
          reconcile(state);
        });
        if (merge) history.resume();
      },
      undo() {
        if (!can(useEditor.getState().role, "edit")) return;
        lastGroup = null;
        useEditor.temporal.getState().undo();
        set(reconcile);
      },
      redo() {
        if (!can(useEditor.getState().role, "edit")) return;
        lastGroup = null;
        useEditor.temporal.getState().redo();
        set(reconcile);
      },
      selectPage(pageId) {
        set((state) => {
          if (!state.doc?.pages.some((p) => p.id === pageId)) return;
          state.selection = {
            pageId,
            modalId: null,
            sectionId: null,
            viewpoint: null,
            shapeId: null,
            itemId: null,
          };
        });
      },
      selectModal(modalId) {
        set((state) => {
          if (!state.doc?.modals.some((m) => m.id === modalId)) return;
          state.selection = { ...state.selection, modalId, shapeId: null, itemId: null };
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
      selectShape(shapeId) {
        set((state) => {
          const frame = state.doc && openFrame(state.doc, state.selection);
          if (shapeId !== null && !frame?.shapes.some((s) => s.id === shapeId)) return;
          state.selection.shapeId = shapeId;
          state.selection.itemId = null;
        });
      },
      selectItem(shapeId, itemId) {
        set((state) => {
          const frame = state.doc && openFrame(state.doc, state.selection);
          const shape = frame?.shapes.find((s) => s.id === shapeId);
          if (!shape?.items.some((item) => item.id === itemId)) return;
          state.selection.shapeId = shapeId;
          state.selection.itemId = itemId;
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

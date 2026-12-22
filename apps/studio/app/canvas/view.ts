/** Where the page is in the workspace: the screen position of its top left corner, and the zoom. */
export interface View {
  x: number;
  y: number;
  z: number;
}
export interface Point {
  x: number;
  y: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 2;
export const ZOOM_STEP = 0.1;
/** The pages panel (224 px, 16 px from the edge, and a gap) covers this much of the left side. */
const LEFT_PANEL = 240;
/** Space left on each side of a fitted page, in the area right of the pages panel. */
const SIDE_GAP = 216;
/** Where the top of a fitted page sits, under the top bar and the page's name. */
export const TOP_MARGIN = 112;

const clamp = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** The point of the page that is under a screen point (both in px). */
export const toPage = (view: View, screen: Point): Point => ({
  x: (screen.x - view.x) / view.z,
  y: (screen.y - view.y) / view.z,
});

/** Zooms to `z` (kept in range) so that the page stays still under `pointer`. */
export function zoomAt(view: View, z: number, pointer: Point): View {
  const next = clamp(z);
  const under = toPage(view, pointer);
  return { x: pointer.x - under.x * next, y: pointer.y - under.y * next, z: next };
}

/** A wheel turn: Ctrl or Cmd with the wheel zooms by a smooth factor. */
export const wheelZoom = (view: View, deltaY: number, pointer: Point): View =>
  zoomAt(view, view.z * Math.exp(-deltaY * 0.002), pointer);

/** The buttons: the next multiple of 10% above or below, so 83% goes to 90% or 80%. */
export function stepZoom(view: View, direction: 1 | -1, pointer: Point): View {
  const tenths = view.z / ZOOM_STEP;
  const next = direction > 0 ? Math.floor(tenths + 1e-9) + 1 : Math.ceil(tenths - 1e-9) - 1;
  return zoomAt(view, next * ZOOM_STEP, pointer);
}

export const panBy = (view: View, dx: number, dy: number): View => ({
  ...view,
  x: view.x + dx,
  y: view.y + dy,
});

/** The width below which the side panels are hidden. */
const NARROW = 900;
const NARROW_TOP = 124;
/** Room kept clear under a boxed page, for the bottom bar. */
const BOTTOM_ROOM = 128;

/**
 * The whole width of the page at a multiple of 10%, centred right of the pages panel. A modal also
 * has to fit in height, and is never fitted larger than 100%: `box` is its height and that cap.
 */
export function fitView(
  workspace: { w: number; h: number },
  pageWidth: number,
  box?: { h: number; max: number },
): View {
  // Under 900 px the pages panel is hidden and the top controls may take a second row.
  const narrow = workspace.w < NARROW;
  const left = narrow ? 0 : LEFT_PANEL;
  const top = narrow ? NARROW_TOP : TOP_MARGIN;
  const room = workspace.w - left;
  const fit = (room - 2 * (narrow ? 8 : SIDE_GAP)) / pageWidth;
  const high = box ? (workspace.h - top - BOTTOM_ROOM) / box.h : Infinity;
  const tenths = Math.floor(Math.min(fit, high, box?.max ?? Infinity) / ZOOM_STEP + 1e-9);
  const z = clamp(tenths * ZOOM_STEP);
  return { x: left + (room - pageWidth * z) / 2, y: top, z };
}

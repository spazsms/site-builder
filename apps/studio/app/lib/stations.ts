import type { Camera } from "@site-builder/editor-kit";
import type { SiteDocument } from "@site-builder/schema";

/** What Add viewpoint uses when the preview has no camera to read: a scene with no viewpoints draws nothing yet. */
export const DEFAULT_CAMERA: Camera = { az: 0, polar: 80, radius: 8, target: [0, 0, 0] };

type Station = Record<string, unknown>;

const sectionOf = (doc: SiteDocument, pageId: string, sectionId: string) =>
  doc.pages.find((page) => page.id === pageId)?.sections.find((s) => s.id === sectionId);

/** The `scene.orbit` stations of a section, edited in place (an Immer draft). */
function stationsOf(doc: SiteDocument, pageId: string, sectionId: string): Station[] | null {
  const section = sectionOf(doc, pageId, sectionId);
  if (section?.type !== "scene.orbit") return null;
  const list = section.props["stations"];
  if (Array.isArray(list)) return list as Station[];
  const created: Station[] = [];
  section.props["stations"] = created;
  return created;
}

/**
 * Edit: appends a viewpoint at `camera`, its card on the side opposite the last one. Returns the
 * new viewpoint's index, or null if the section is not a `scene.orbit`.
 */
export function addStation(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  camera: Camera,
): number | null {
  const list = stationsOf(doc, pageId, sectionId);
  if (!list) return null;
  const last = list.at(-1)?.["side"];
  list.push({
    ...camera,
    side: last === "left" ? "right" : "left",
    label: `Viewpoint ${list.length + 1}`,
  });
  return list.length - 1;
}

/** Edit: replaces one viewpoint. The card has checked it against the station schema. */
export function setStation(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  index: number,
  station: Station,
) {
  const list = stationsOf(doc, pageId, sectionId);
  if (list?.[index]) list[index] = station;
}

/** Edit: points a viewpoint's camera at a new place and leaves its text and card side alone. */
export function recaptureStation(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  index: number,
  camera: Camera,
) {
  const station = stationsOf(doc, pageId, sectionId)?.[index];
  if (station) Object.assign(station, camera);
}

/** Edit: moves a viewpoint to another place in the scroll order. */
export function moveStation(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  from: number,
  to: number,
) {
  const list = stationsOf(doc, pageId, sectionId);
  if (!list?.[from] || to < 0 || to >= list.length) return;
  list.splice(to, 0, ...list.splice(from, 1));
}

/** Edit: removes a viewpoint. */
export function removeStation(doc: SiteDocument, pageId: string, sectionId: string, index: number) {
  stationsOf(doc, pageId, sectionId)?.splice(index, 1);
}

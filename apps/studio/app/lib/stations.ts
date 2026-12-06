import { viewpointListOf } from "@site-builder/blocks";
import type { Camera } from "@site-builder/editor-kit";
import type { SiteDocument } from "@site-builder/schema";

/** The camera of a `scene.orbit` station: the angles, not where the camera ended up. */
export type Pose = Pick<Camera, "az" | "polar" | "radius" | "target">;

/** What Add viewpoint uses when the preview has no camera to read: a scene with no viewpoints draws nothing yet. */
export const DEFAULT_CAMERA: Pose = { az: 0, polar: 80, radius: 8, target: [0, 0, 0] };

/** Where a journey's first route point goes when the preview has nothing to read. */
const DEFAULT_ROUTE_START: [number, number, number] = [0, 1.5, 6];
const MAX_ROUTE_POINTS = 16;
/** The least a milestone may sit past the one before it: the schema wants them strictly in order. */
const MIN_GAP = 0.001;

type Entry = Record<string, unknown>;
type Failure = { error: string };

const sectionOf = (doc: SiteDocument, pageId: string, sectionId: string) =>
  doc.pages.find((page) => page.id === pageId)?.sections.find((s) => s.id === sectionId);

/** The viewpoint list of a scene section (`stations`, `milestones` or `sections`), edited in place. */
function entriesOf(doc: SiteDocument, pageId: string, sectionId: string, type?: string) {
  const section = sectionOf(doc, pageId, sectionId);
  const list = section && viewpointListOf(section.type);
  if (!section || !list || (type && section.type !== type)) return null;
  const entries = section.props[list.key];
  if (Array.isArray(entries)) return entries as Entry[];
  const created: Entry[] = [];
  section.props[list.key] = created;
  return created;
}

const pick = ({ az, polar, radius, target }: Pose): Pose => ({ az, polar, radius, target });
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Edit: appends a viewpoint at `camera`, its card on the side opposite the last one. Returns the
 * new viewpoint's index, or null if the section is not a `scene.orbit`.
 */
export function addStation(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  camera: Pose,
): number | null {
  const list = entriesOf(doc, pageId, sectionId, "scene.orbit");
  if (!list) return null;
  const last = list.at(-1)?.["side"];
  list.push({
    ...pick(camera),
    side: last === "left" ? "right" : "left",
    label: `Viewpoint ${list.length + 1}`,
  });
  return list.length - 1;
}

/**
 * Edit: appends a milestone at `u`, how far along the route the object is. A milestone must sit
 * past the last one. When the object is not past it (a route with one milestone pins the object at
 * it, so the preview can never move on), the new one goes halfway to the end of the route and is
 * moved from its card. Only a last milestone with no room left refuses, with the reason.
 */
export function addMilestone(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  u: number | null,
): { index: number } | Failure {
  const list = entriesOf(doc, pageId, sectionId, "scene.journey");
  if (!list) return { error: "Select a journey first." };
  const lastAt = list.at(-1)?.["at"];
  // With none yet there is nothing to compare: the first goes at the start, or wherever the object is.
  let at = Math.round(clamp(u ?? 0, 0, 1) * 1000) / 1000;
  if (typeof lastAt === "number" && at <= lastAt + MIN_GAP) {
    at = Math.round(((lastAt + 1) / 2) * 1000) / 1000;
    if (at <= lastAt + MIN_GAP) {
      return { error: "The last milestone is at the end of the route. Move it earlier first." };
    }
  }
  list.push({
    at,
    side: list.at(-1)?.["side"] === "left" ? "right" : "left",
    label: `Milestone ${list.length + 1}`,
  });
  return { index: list.length - 1 };
}

/**
 * Edit: adds a route point where the camera is. A route needs two points, so the first one added
 * to an empty route brings a second, 10 units ahead of it; drag the camera and add more from there.
 */
export function addRoutePoint(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  position: [number, number, number] | null,
): Failure | null {
  const section = sectionOf(doc, pageId, sectionId);
  if (section?.type !== "scene.journey") return { error: "Select a journey first." };
  const route = Array.isArray(section.props["route"])
    ? (section.props["route"] as [number, number, number][])
    : [];
  if (route.length >= MAX_ROUTE_POINTS) {
    return { error: `A route has at most ${MAX_ROUTE_POINTS} points.` };
  }
  const point = (position ?? DEFAULT_ROUTE_START).map((value) =>
    clamp(Math.round(value * 10) / 10, -100, 100),
  ) as [number, number, number];
  section.props["route"] =
    route.length === 0
      ? [point, [point[0], point[1], clamp(point[2] - 10, -100, 100)]]
      : [...route, point];
  return null;
}

/** Edit: appends a reveal section, its turn a third of a rotation past the last one. Null when the block is full. */
export function addRevealSection(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
): number | null {
  const list = entriesOf(doc, pageId, sectionId, "scene.reveal");
  if (!list || list.length >= 6) return null;
  const last = list.at(-1)?.["turn"];
  list.push({
    heading: "Headline",
    align: "center",
    tone: "default",
    turn: clamp((typeof last === "number" ? last : -120) + 120, -720, 720),
  });
  return list.length - 1;
}

/**
 * Edit: replaces one entry. The card has checked it against the entry schema. A milestone's place on
 * the route is kept between its neighbours, since the journey schema wants them in order.
 */
export function setStation(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  index: number,
  entry: Entry,
) {
  const list = entriesOf(doc, pageId, sectionId);
  if (!list?.[index]) return;
  const next = { ...entry };
  if (
    sectionOf(doc, pageId, sectionId)?.type === "scene.journey" &&
    typeof next["at"] === "number"
  ) {
    const before = list[index - 1]?.["at"];
    const after = list[index + 1]?.["at"];
    next["at"] = clamp(
      next["at"],
      typeof before === "number" ? before + MIN_GAP : 0,
      typeof after === "number" ? after - MIN_GAP : 1,
    );
  }
  list[index] = next;
}

/** Edit: points a viewpoint's camera at a new place and leaves its text and card side alone. */
export function recaptureStation(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  index: number,
  camera: Pose,
) {
  const station = entriesOf(doc, pageId, sectionId, "scene.orbit")?.[index];
  if (station) Object.assign(station, pick(camera));
}

/** Edit: moves a milestone to where the object is now on the route, if that keeps the order. */
export function recaptureMilestone(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  index: number,
  u: number,
): Failure | null {
  const list = entriesOf(doc, pageId, sectionId, "scene.journey");
  if (!list?.[index]) return { error: "That milestone is gone." };
  const at = Math.round(clamp(u, 0, 1) * 1000) / 1000;
  const before = list[index - 1]?.["at"];
  const after = list[index + 1]?.["at"];
  if (
    (typeof before === "number" && at <= before + MIN_GAP) ||
    (typeof after === "number" && at >= after - MIN_GAP)
  ) {
    return {
      error: "That is not between the neighbouring milestones. Scroll the preview there first.",
    };
  }
  const milestone = list[index];
  if (milestone) milestone["at"] = at;
  return null;
}

/**
 * Edit: moves an entry to another place in the scroll order. For a journey the positions on the
 * route stay with their slots, so the milestones remain in order.
 */
export function moveStation(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  from: number,
  to: number,
) {
  const list = entriesOf(doc, pageId, sectionId);
  if (!list?.[from] || to < 0 || to >= list.length) return;
  const slots = list.map((entry) => entry["at"]);
  list.splice(to, 0, ...list.splice(from, 1));
  if (sectionOf(doc, pageId, sectionId)?.type === "scene.journey") {
    list.forEach((entry, i) => (entry["at"] = slots[i]));
  }
}

/** Edit: removes an entry. */
export function removeStation(doc: SiteDocument, pageId: string, sectionId: string, index: number) {
  entriesOf(doc, pageId, sectionId)?.splice(index, 1);
}

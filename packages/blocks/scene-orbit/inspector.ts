import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Orbit showcase",
  fields: {
    model: { label: "Model", tab: "scene", order: 1 },
    "model.assetId": { label: "Model file", control: "asset", assetKind: "model" },
    // Edited one at a time in the studio's viewpoint card, so the list itself is not drawn.
    stations: { label: "Viewpoints", itemLabel: "Viewpoint", tab: "scene", order: 2, hidden: true },
    "stations.label": { label: "Name", order: 1, help: "Shown on the scroll markers." },
    "stations.eyebrow": { label: "Eyebrow", order: 2 },
    "stations.heading": { label: "Heading", order: 3 },
    "stations.body": { label: "Text", order: 4 },
    "stations.side": { label: "Card side", order: 5 },
    "stations.az": { label: "Angle (°)", order: 6, help: "Around the model; 0 is the front." },
    "stations.polar": { label: "Height (°)", order: 7, help: "Down from straight above." },
    "stations.radius": { label: "Distance", order: 8 },
    "stations.target": { label: "Look at", order: 9 },
    hold: { label: "Pause at each viewpoint", control: "slider", tab: "scene", order: 3 },
    smoothing: { label: "Camera smoothing", tab: "scene", order: 4 },
    fallbacks: { label: "Fallbacks", tab: "scene", order: 5 },
    "fallbacks.poster": { label: "Show a poster image when WebGL isn't available" },
    "fallbacks.reducedMotionCut": { label: "Cut between viewpoints for reduced motion" },
  },
};

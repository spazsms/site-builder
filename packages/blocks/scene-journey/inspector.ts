import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Journey",
  fields: {
    model: { label: "Model", tab: "scene", order: 1 },
    "model.assetId": { label: "Model file", control: "asset", assetKind: "model" },
    route: {
      label: "Route",
      itemLabel: "Point",
      tab: "scene",
      order: 2,
      help: "The path the model flies, start to destination. At least two points.",
    },
    // Edited one at a time in the studio's viewpoint card, so the list itself is not drawn.
    milestones: {
      label: "Milestones",
      itemLabel: "Milestone",
      tab: "scene",
      order: 3,
      hidden: true,
      help: "Stops along the route, in order.",
    },
    "milestones.label": { label: "Name", order: 1, help: "Shown on the scroll markers." },
    "milestones.eyebrow": { label: "Eyebrow", order: 2 },
    "milestones.heading": { label: "Heading", order: 3 },
    "milestones.body": { label: "Text", order: 4 },
    "milestones.side": { label: "Card side", order: 5 },
    "milestones.at": {
      label: "Position on route",
      control: "slider",
      order: 6,
      help: "0 is the start, 1 the destination.",
    },
    camera: { label: "Chase camera", tab: "scene", order: 4 },
    "camera.back": { label: "Distance behind" },
    "camera.up": { label: "Height above" },
    hold: { label: "Pause at each milestone", control: "slider", tab: "scene", order: 5 },
    smoothing: { label: "Camera smoothing", tab: "scene", order: 6 },
    fallbacks: { label: "Fallbacks", tab: "scene", order: 7 },
    "fallbacks.poster": { label: "Show a poster image when WebGL isn't available" },
    "fallbacks.reducedMotionCut": { label: "Cut between milestones for reduced motion" },
  },
};

import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Reveal",
  fields: {
    model: { label: "Model", tab: "scene", order: 1 },
    "model.assetId": { label: "Model file", control: "asset", assetKind: "model" },
    // Edited one at a time in the studio's viewpoint card, so the list itself is not drawn.
    sections: {
      label: "Sections",
      itemLabel: "Section",
      tab: "scene",
      order: 2,
      hidden: true,
      help: "One headline each, in order. The model sits in front of the headline.",
    },
    "sections.heading": { label: "Headline", order: 1, help: "The giant text behind the model." },
    "sections.eyebrow": { label: "Eyebrow", order: 2 },
    "sections.body": { label: "Text", order: 3 },
    "sections.align": { label: "Model position", order: 4 },
    "sections.turn": {
      label: "Turn (°)",
      control: "slider",
      order: 5,
      help: "How far the model has turned by here.",
    },
    "sections.tone": { label: "Background", order: 6 },
    cover: { label: "Cover size", control: "slider", tab: "scene", order: 3 },
    hold: { label: "Pause on each section", control: "slider", tab: "scene", order: 4 },
    smoothing: { label: "Camera smoothing", tab: "scene", order: 5 },
    fallbacks: { label: "Fallbacks", tab: "scene", order: 6 },
    "fallbacks.poster": { label: "Show a poster image when WebGL isn't available" },
    "fallbacks.reducedMotionCut": { label: "Cut between sections for reduced motion" },
  },
};

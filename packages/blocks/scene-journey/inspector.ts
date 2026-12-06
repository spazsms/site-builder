import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Journey",
  fields: {
    model: { label: "Model" },
    route: { label: "Route" },
    milestones: { label: "Milestones" },
    camera: { label: "Chase camera" },
    hold: { label: "Pause at each milestone" },
    smoothing: { label: "Camera smoothing" },
    fallbacks: { label: "Fallbacks" },
  },
};

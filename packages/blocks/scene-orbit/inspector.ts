import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Orbit showcase",
  fields: {
    model: { label: "Model" },
    hold: { label: "Pause at each viewpoint" },
    smoothing: { label: "Camera smoothing" },
    fallbacks: { label: "Fallbacks" },
    stations: { label: "Viewpoints" },
  },
};

import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Reveal",
  fields: {
    model: { label: "Model" },
    sections: { label: "Sections" },
    cover: { label: "Cover size" },
    hold: { label: "Pause on each section" },
    smoothing: { label: "Camera smoothing" },
    fallbacks: { label: "Fallbacks" },
  },
};

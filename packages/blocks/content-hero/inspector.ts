import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Hero",
  fields: {
    eyebrow: { label: "Eyebrow" },
    title: { label: "Title" },
    body: { label: "Text" },
    actions: { label: "Buttons" },
  },
};

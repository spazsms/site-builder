import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "FAQ",
  fields: {
    heading: { label: "Heading" },
    intro: { label: "Intro" },
    items: { label: "Questions" },
  },
};

import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Features",
  fields: {
    heading: { label: "Heading" },
    intro: { label: "Intro" },
    items: { label: "Features" },
  },
};

import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Pricing",
  fields: {
    heading: { label: "Heading" },
    intro: { label: "Intro" },
    plans: { label: "Plans" },
    note: { label: "Note" },
  },
};

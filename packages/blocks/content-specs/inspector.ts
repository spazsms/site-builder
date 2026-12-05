import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Specifications",
  fields: {
    heading: { label: "Heading" },
    intro: { label: "Intro" },
    rows: { label: "Rows" },
    note: { label: "Note" },
  },
};

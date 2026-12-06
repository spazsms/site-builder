import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Specifications",
  fields: {
    heading: { label: "Heading" },
    intro: { label: "Introduction" },
    rows: { label: "Rows", itemLabel: "Row" },
    "rows.label": { label: "Name" },
    "rows.value": { label: "Value" },
    note: { label: "Note" },
  },
};

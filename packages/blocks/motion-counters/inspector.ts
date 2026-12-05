import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Counters",
  fields: {
    heading: { label: "Heading" },
    items: { label: "Numbers" },
    note: { label: "Note" },
  },
};

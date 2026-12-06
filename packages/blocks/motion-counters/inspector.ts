import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Counters",
  fields: {
    heading: { label: "Heading" },
    items: { label: "Counters", itemLabel: "Counter" },
    "items.label": { label: "Name", order: 1 },
    "items.value": { label: "Value", order: 2 },
    "items.prefix": { label: "Before the number", help: "For example a currency sign." },
    "items.suffix": { label: "After the number", help: "For example % or k." },
    note: { label: "Note" },
  },
};

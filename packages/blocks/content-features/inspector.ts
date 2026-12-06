import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Features",
  fields: {
    heading: { label: "Heading" },
    intro: { label: "Introduction" },
    items: { label: "Features", itemLabel: "Feature" },
    "items.title": { label: "Title" },
    "items.body": { label: "Text" },
  },
};

import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Call to action",
  fields: {
    heading: { label: "Heading" },
    body: { label: "Text" },
    actions: { label: "Buttons" },
  },
};

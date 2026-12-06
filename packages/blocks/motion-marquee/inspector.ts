import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Marquee",
  fields: {
    label: { label: "Name", help: "Read out by screen readers to describe the strip." },
    items: { label: "Words", itemLabel: "Word" },
  },
};

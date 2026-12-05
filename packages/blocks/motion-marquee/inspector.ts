import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Marquee",
  fields: {
    label: { label: "Name" },
    items: { label: "Items" },
  },
};

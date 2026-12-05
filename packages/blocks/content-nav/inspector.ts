import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Navigation",
  fields: { brand: { label: "Brand name" }, links: { label: "Links" } },
};

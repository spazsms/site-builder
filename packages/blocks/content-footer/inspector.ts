import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Footer",
  fields: { text: { label: "Text" }, links: { label: "Links" } },
};

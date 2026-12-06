import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Footer",
  fields: {
    text: { label: "Text" },
    links: { label: "Links", itemLabel: "Link" },
    "links.label": { label: "Link text" },
    "links.href": { label: "Address", help: "A web address or a path such as /contact." },
  },
};

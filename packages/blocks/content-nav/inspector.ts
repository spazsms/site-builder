import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Navigation",
  fields: {
    brand: { label: "Brand name", help: "Shown as the link to the home page." },
    links: { label: "Links", itemLabel: "Link" },
    "links.label": { label: "Link text" },
    "links.href": {
      label: "Address",
      help: "A web address, mailto: or tel: link, or a path such as /specs.",
    },
  },
};

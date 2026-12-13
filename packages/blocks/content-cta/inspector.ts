import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Call to action",
  fields: {
    heading: { label: "Heading" },
    body: { label: "Text" },
    actions: { label: "Buttons", itemLabel: "Button" },
    "actions.label": { label: "Button text" },
    "actions.href": {
      label: "Link",
      help: "A web address, mailto: or tel: link, or a path such as /specs.",
    },
  },
};

import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Pricing",
  fields: {
    heading: { label: "Heading" },
    intro: { label: "Introduction" },
    plans: { label: "Plans", itemLabel: "Plan" },
    "plans.name": { label: "Name" },
    "plans.price": { label: "Price", help: "Free text, so you choose the currency and period." },
    "plans.description": { label: "Description" },
    "plans.features": { label: "Included", itemLabel: "Feature" },
    "plans.badge": {
      label: "Badge",
      help: "A short label such as Recommended. The plan is highlighted.",
    },
    "plans.action": { label: "Button" },
    "plans.action.label": { label: "Button text" },
    "plans.action.href": { label: "Link", help: "A web address or a path such as /contact." },
    note: { label: "Note" },
  },
};

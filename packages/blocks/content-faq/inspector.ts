import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "FAQ",
  fields: {
    heading: { label: "Heading" },
    intro: { label: "Introduction" },
    items: { label: "Questions", itemLabel: "Question" },
    "items.question": { label: "Question", order: 1 },
    "items.answer": { label: "Answer", order: 2 },
  },
};

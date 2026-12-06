import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Split text",
  fields: {
    text: { label: "Text", help: "Shown as a large heading that reveals as you scroll." },
  },
};

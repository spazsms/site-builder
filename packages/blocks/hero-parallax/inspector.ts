import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Parallax hero",
  fields: {
    eyebrow: { label: "Eyebrow", help: "A short line above the heading." },
    title: { label: "Heading", help: "The page's main heading." },
    body: { label: "Text" },
    actions: { label: "Buttons", itemLabel: "Button" },
    "actions.label": { label: "Button text" },
    "actions.href": {
      label: "Link",
      help: "A web address, mailto: or tel: link, or a path such as /specs.",
    },
    layers: {
      label: "Image layers",
      itemLabel: "Layer",
      tab: "style",
      help: "Back to front. A deeper layer moves further as you scroll.",
    },
    "layers.assetId": { label: "Image", control: "asset", assetKind: "image" },
    "layers.depth": { label: "Depth", control: "slider" },
  },
};

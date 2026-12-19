// A small canvas site, for the tests of the schema, the diff, `liveSite` and (as JSON) the database.
import type { Frame, Item, Shape } from "../src/canvas";
import type { SiteDocument } from "../src/site-document";

const at = (id: string, x: number, y: number, w: number, h: number) => ({ id, x, y, w, h });

export const textItem = (id: string, text: string): Item => ({
  ...at(id, 24, 24, 240, 48),
  type: "text",
  role: "title",
  text,
  font: "Unbounded",
  size: 36,
  color: null,
  align: "left",
  wrap: false,
  action: { type: "none" },
});

export const buttonItem = (
  id: string,
  action: Extract<Item, { type: "button" }>["action"],
): Item => ({
  ...at(id, 24, 96, 160, 46),
  type: "button",
  label: "Pre-order Mote",
  look: "filled",
  size: "m",
  bg: null,
  fg: "#ffffff",
  radius: 16,
  action,
});

export const imageItem = (id: string, assetId: string | null): Item => ({
  ...at(id, 24, 160, 240, 160),
  type: "image",
  assetId,
  alt: "",
  action: { type: "none" },
});

export const shape = (id: string, items: Item[], more: Partial<Shape> = {}): Shape => ({
  ...at(id, 24, 24, 480, 384),
  type: "rect",
  name: id,
  pinned: true,
  fill: null,
  points: [],
  items,
  ...more,
});

/** One canvas page whose button opens the one modal, which holds a form. */
export function canvasSite(): SiteDocument {
  const home: Frame = {
    w: 960,
    h: 1200,
    shapes: [
      shape("headline", [
        textItem("title", "Small enough to lose."),
        buttonItem("order", { type: "modal", modalId: "preorder" }),
      ]),
      shape("photo", [imageItem("picture", "ast_photo")], { x: 528 }),
      shape(
        "picker",
        [
          {
            ...at("object", 0, 0, 240, 240),
            type: "object",
            assetId: "ast_speaker",
            posterId: "ast_poster",
            label: "Speaker",
            mode: "turn",
          },
          { ...at("turn", 0, 250, 120, 24), type: "slider", objectId: "object", label: "Turn" },
          {
            ...at("colours", 0, 280, 238, 46),
            type: "swatches",
            objectId: "object",
            colors: [{ name: "Ember", hex: "#D4440F" }],
          },
        ],
        {
          type: "free",
          y: 432,
          fill: "match",
          points: [
            [0, 0],
            [1, 0.5],
            [0, 1],
          ],
        },
      ),
      shape(
        "gallery",
        [
          {
            ...at("track", 0, 0, 480, 360),
            type: "track",
            panels: [
              {
                id: "kitchen",
                heading: "Kitchen",
                text: "On the shelf",
                assetId: "ast_panel",
                bg: "#2747C7",
                fg: "#ffffff",
              },
            ],
          },
        ],
        { y: 840 },
      ),
    ],
  };
  const asset = (kind: "image" | "model", file: string) => ({
    kind,
    url: `/assets/${file}`,
    bytes: 100,
    originalBytes: 100,
  });
  return {
    schemaVersion: 3,
    site: { id: "site_canvas", workspaceId: "ws_1", name: "Mote", locale: "en" },
    theme: {
      colors: { bg: "#ffffff", ink: "#10131c", accent: "#d4440f" },
      fonts: { heading: "Unbounded", body: "Geist" },
      radius: 16,
      motion: "full",
    },
    pages: [
      {
        id: "home",
        path: "/",
        seo: { title: "Mote", description: "" },
        sections: [],
        canvas: home,
      },
    ],
    modals: [
      {
        id: "preorder",
        name: "Pre-order",
        frame: {
          w: 480,
          h: 336,
          shapes: [
            shape("signup", [
              {
                ...at("email", 24, 24, 432, 72),
                type: "field",
                name: "email",
                label: "Email",
                input: "email",
                required: true,
              },
              buttonItem("send", { type: "form" }),
              buttonItem("dismiss", { type: "close" }),
            ]),
          ],
        },
      },
    ],
    assets: {
      ast_photo: asset("image", "photo.webp"),
      ast_speaker: asset("model", "speaker.glb"),
      ast_poster: asset("image", "poster.webp"),
      ast_panel: asset("image", "panel.webp"),
    },
  };
}

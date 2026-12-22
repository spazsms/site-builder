// The canvas page that phase 7 draws: one of every shape the page can hold. Later steps add the
// items they draw (links, media, floating shapes, modals). `npm run e2e:export` publishes it.
import type { Item, Shape, SiteDocument } from "../packages/schema/src/index.ts";
import {
  buttonItem,
  canvasSite,
  imageItem,
  shape,
  textItem,
} from "../packages/schema/testing/canvas.ts";

const at = (id: string, x: number, y: number, w: number, h: number) => ({ id, x, y, w, h });

/** `twice`: every text is twice as long, to see that nothing is cut off or overlaps. */
export function canvasFixture({ twice = false }: { twice?: boolean } = {}): SiteDocument {
  const say = (text: string) => (twice ? `${text} ${text}` : text);
  const text = (id: string, value: string, more: Partial<Extract<Item, { type: "text" }>> = {}) =>
    ({ ...textItem(id, say(value)), ...more }) as Item;

  const base = canvasSite();
  const shapes: Shape[] = [
    shape(
      "headline",
      [
        text("title", "Small enough to lose.", { ...at("title", 24, 24, 456, 96), wrap: true }),
        text(
          "body",
          "A pocket speaker with a loop on top, made for places speakers do not usually go.",
          {
            ...at("body", 24, 144, 336, 96),
            role: "body",
            size: 17,
            wrap: true,
            font: null,
          },
        ),
        { ...buttonItem("order", { type: "modal", modalId: "preorder" }), x: 24, y: 312 },
      ],
      { x: 24, y: 24, w: 504, h: 384, fill: "#efe7da" },
    ),
    shape(
      "speaker",
      [
        {
          ...at("object", 48, 48, 288, 288),
          type: "object",
          assetId: "ast_speaker",
          posterId: "ast_poster",
          label: "Speaker",
          mode: "turn",
        },
      ],
      {
        type: "sphere",
        x: 552,
        y: 24,
        w: 384,
        h: 384,
        fill: "#d4e0f7",
      },
    ),
    shape(
      "wide",
      [
        text("wide-title", "Made to ride along", {
          ...at("wide-title", 24, 24, 400, 56),
          size: 32,
          color: "#ffffff",
        }),
        { ...imageItem("wide-image", "ast_photo"), ...at("wide-image", 24, 104, 864, 120) },
        {
          ...buttonItem("wide-button", { type: "link", href: "https://example.com/" }),
          look: "outline",
          bg: "#ffffff",
          x: 24,
          y: 244,
          w: 160,
          h: 46,
        } as Item,
        {
          ...buttonItem("wide-link", { type: "page", pageId: "home" }),
          look: "link",
          fg: "#ffffff",
          x: 220,
          y: 244,
          w: 160,
          h: 46,
        } as Item,
      ],
      { x: 24, y: 432, w: 912, h: 312, fill: "#10131c" },
    ),
    shape(
      "badge",
      [
        text("badge-title", "Ember", {
          ...at("badge-title", 40, 100, 180, 48),
          size: 28,
          color: "#ffffff",
        }),
      ],
      {
        type: "free",
        x: 24,
        y: 768,
        w: 360,
        h: 240,
        fill: "#d4440f",
        points: [
          [0, 0.1],
          [1, 0],
          [0.85, 1],
          [0.05, 0.9],
        ],
      },
    ),
    shape(
      "note",
      [
        text("note-text", "Ships in spring.", {
          ...at("note-text", 0, 0, 280, 40),
          role: "body",
          size: 24,
          font: null,
          action: { type: "shape", shapeId: "headline" },
        }),
      ],
      {
        type: "loose",
        x: 480,
        y: 840,
        w: 280,
        h: 40,
      },
    ),
    shape(
      "media",
      [
        {
          ...at("gif", 24, 24, 384, 216),
          type: "gif",
          assetId: "ast_gif",
          alt: "A square sliding across a dark frame",
          action: { type: "none" },
        },
        {
          ...at("video", 432, 24, 384, 216),
          type: "video",
          assetId: "ast_video",
          label: "A square sliding across a dark frame, as a video",
          action: { type: "none" },
        },
        {
          ...at("pdf", 24, 264, 456, 72),
          type: "pdf",
          assetId: "ast_pdf",
          label: "Mote spec sheet",
          action: { type: "none" },
        },
      ],
      { x: 24, y: 1056, w: 912, h: 360, fill: "#efe7da" },
    ),
    shape(
      "gallery",
      [
        {
          ...at("track", 0, 0, 912, 336),
          type: "track",
          panels: [
            ["kitchen", "Kitchen", "On the shelf, over the tap", "#2747c7", "#ffffff"],
            ["bike", "Bike", "Strapped to the bars", "#f3b79e", "#10131c"],
            ["desk", "Desk", "Next to the cold coffee", "#2f6b4f", "#ffffff"],
            ["beach", "Beach", "Half buried, still playing", "#e7d9a8", "#10131c"],
          ].map(([id, heading, words, bg, fg]) => ({
            id: `track-${id}`,
            heading: heading!,
            text: say(words!),
            assetId: id === "kitchen" ? "ast_panel" : null,
            bg: bg!,
            fg: fg!,
          })),
        },
      ],
      { x: 24, y: 1440, w: 912, h: 336 },
    ),
    shape(
      "cards",
      [
        {
          ...at("stack", 0, 0, 456, 552),
          type: "stack",
          panels: [
            ["pocket", "Pocket it", "Smaller than a bar of soap.", "#b83a0c", "#ffffff"],
            [
              "hang",
              "Hang it",
              "The loop fits a hook, a strap or a tent pole.",
              "#10131c",
              "#ffffff",
            ],
            [
              "pair",
              "Pair it",
              "Put two in a room and they split left and right.",
              "#c9d2ff",
              "#10131c",
            ],
          ].map(([id, heading, words, bg, fg]) => ({
            id: `card-${id}`,
            heading: heading!,
            text: say(words!),
            assetId: null,
            bg: bg!,
            fg: fg!,
          })),
        },
      ],
      { x: 24, y: 1800, w: 456, h: 552 },
    ),
    // The end of a long page: the floating shape below has to stay on screen all the way down.
    shape(
      "end",
      [
        text("end-text", "The end.", {
          ...at("end-text", 0, 0, 280, 40),
          role: "body",
          size: 24,
          font: null,
        }),
      ],
      { type: "loose", x: 24, y: 3000, w: 280, h: 40 },
    ),
    shape(
      "float",
      [
        {
          ...buttonItem("float-button", { type: "modal", modalId: "preorder" }),
          label: "Order now",
          x: 16,
          y: 8,
        } as Item,
      ],
      { x: 756, y: 720, w: 180, h: 64, pinned: false, fill: "#2747c7" },
    ),
  ];
  const page = base.pages[0]!;
  // A modal that holds a title, a few words and a button that closes it.
  const modal = {
    id: "preorder",
    name: "Pre-order",
    frame: {
      w: 480,
      h: 360,
      shapes: [
        shape(
          "signup",
          [
            text("modal-title", "Pre-orders open soon", {
              ...at("modal-title", 24, 48, 408, 40),
              size: 24,
            }),
            text("modal-body", "Leave your email and we will write when the first Motes ship.", {
              ...at("modal-body", 24, 112, 408, 72),
              role: "body",
              size: 17,
              font: null,
              wrap: true,
            }),
            {
              ...buttonItem("not-now", { type: "close" }),
              label: "Not now",
              look: "outline",
              fg: null,
              x: 24,
              y: 264,
            } as Item,
          ],
          { x: 0, y: 0, w: 480, h: 360 },
        ),
      ],
    },
  };
  return {
    ...base,
    modals: [modal],
    pages: [{ ...page, canvas: { w: 960, h: 3200, shapes } }],
    assets: {
      ast_photo: { kind: "image", url: "/assets/parallax-far.svg", bytes: 1, originalBytes: 1 },
      ast_speaker: { kind: "model", url: "/assets/kestrel.glb", bytes: 1, originalBytes: 1 },
      ast_poster: { kind: "image", url: "/assets/kestrel-poster.jpg", bytes: 1, originalBytes: 1 },
      ast_panel: { kind: "image", url: "/assets/parallax-mid.svg", bytes: 1, originalBytes: 1 },
      ast_gif: {
        kind: "gif",
        url: "/assets/canvas-fixture.gif",
        bytes: 14545,
        originalBytes: 14545,
      },
      ast_video: {
        kind: "video",
        url: "/assets/canvas-fixture.webm",
        bytes: 3036,
        originalBytes: 3036,
      },
      ast_pdf: { kind: "pdf", url: "/assets/canvas-fixture.pdf", bytes: 600, originalBytes: 600 },
    },
  };
}

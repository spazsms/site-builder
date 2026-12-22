// A page for the 3D items: six objects (only four may run at once), text over one of them, a slider,
// one object in a floating shape and one in a modal. `npm run e2e:canvas` publishes it.
import type { Item, SiteDocument } from "../packages/schema/src/index.ts";
import { buttonItem, shape, textItem } from "../packages/schema/testing/canvas.ts";
import { canvasFixture } from "./canvas-fixture.ts";

const object = (id: string, label: string, x = 0, y = 0, size = 240): Item => ({
  id,
  x,
  y,
  w: size,
  h: size,
  type: "object",
  assetId: "ast_speaker",
  posterId: "ast_poster",
  label,
  mode: "turn",
});

export function objectsFixture(): SiteDocument {
  const base = canvasFixture();
  const six = [1, 2, 3, 4, 5, 6].map((n) =>
    shape(
      `object-${n}`,
      [
        object(`model-${n}`, `Speaker ${n}`),
        ...(n === 1
          ? [
              {
                ...textItem("over", "Text over the object"),
                x: 24,
                y: 96,
                w: 200,
                h: 40,
              },
              {
                id: "spin",
                x: 0,
                y: 240,
                w: 240,
                h: 48,
                type: "slider",
                objectId: "model-1",
                label: "Turn the speaker",
              } as Item,
            ]
          : []),
      ],
      // Two rows of three, all on the first screen.
      { x: 24 + ((n - 1) % 3) * 312, y: 24 + Math.floor((n - 1) / 3) * 336, w: 240, h: 288 },
    ),
  );
  const extra = [
    shape(
      "apart",
      [
        { ...object("model-apart", "Taken apart", 24, 0), mode: "parts" } as Item,
        {
          id: "pull",
          x: 24,
          y: 252,
          w: 300,
          h: 24,
          type: "slider",
          objectId: "model-apart",
          label: "Pull the parts apart",
        },
      ],
      { x: 24, y: 1000, w: 360, h: 288 },
    ),
    shape(
      "colour",
      [
        object("model-colour", "Coloured speaker", 60, 0),
        {
          id: "swatches",
          x: 60,
          y: 252,
          w: 240,
          h: 46,
          type: "swatches",
          objectId: "model-colour",
          colors: [
            { name: "Ember", hex: "#d4440f" },
            { name: "Forest", hex: "#1f7a4d" },
          ],
        },
      ],
      { x: 432, y: 1000, w: 360, h: 312, fill: "match" },
    ),
    shape(
      "open",
      [{ ...buttonItem("open-modal", { type: "modal", modalId: "viewer" }), x: 0, y: 0 }],
      { type: "loose", x: 24, y: 1800, w: 200, h: 48 },
    ),
    shape("floating", [object("model-float", "Floating speaker", 0, 0, 144)], {
      x: 792,
      y: 640,
      w: 144,
      h: 144,
      pinned: false,
    }),
  ];
  const page = base.pages[0]!;
  return {
    ...base,
    modals: [
      {
        id: "viewer",
        name: "Viewer",
        frame: {
          w: 480,
          h: 360,
          shapes: [
            shape("viewer-shape", [object("model-modal", "Speaker in a dialog", 120, 60)], {
              x: 0,
              y: 0,
              w: 480,
              h: 360,
            }),
          ],
        },
      },
    ],
    pages: [{ ...page, canvas: { w: 960, h: 2000, shapes: [...six, ...extra] } }],
  };
}

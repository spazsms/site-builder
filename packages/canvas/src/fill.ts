import type { FillResult } from "@site-builder/contract";
import type { Item, Shape } from "@site-builder/schema";
import { MARGIN } from "./geometry";

/**
 * Where the content of a fill goes. Claude chooses what a shape holds; the places are decided here,
 * by one layout per kind, so no answer can put an item outside its shape or over another.
 */

type LayoutResult = Extract<FillResult, { kind: "layout" }>;
type Box = { x: number; y: number; w: number; h: number };
/** One thing in the column: the height it wants, the width it takes, and how it is made. */
type Row = { h: number; w: number; make: (box: Box, scale: number) => Item };

const GAP = 12;
const BUTTON_HEIGHT = 46;
const PANEL_COLOURS: [bg: string, fg: string][] = [
  ["#2747c7", "#ffffff"],
  ["#f3b79e", "#10131c"],
  ["#2f6b4f", "#ffffff"],
  ["#e7d9a8", "#10131c"],
];

/** The corners of the largest upright box inside a drawn outline, as fractions of the shape. */
function insideOutline(points: Shape["points"]): [number, number, number, number] {
  const N = 20;
  const inside = (u: number, v: number) => {
    let odd = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i]!;
      const [xj, yj] = points[j]!;
      if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) odd = !odd;
    }
    return odd;
  };
  const grid = Array.from({ length: N + 1 }, (_, y) =>
    Array.from({ length: N + 1 }, (_, x) => inside(x / N, y / N)),
  );
  let best: [number, number, number, number] = [0.2, 0.2, 0.6, 0.6];
  let top = 0;
  for (let y0 = 0; y0 < N; y0++) {
    for (let x0 = 0; x0 < N; x0++) {
      if (!grid[y0]![x0]) continue;
      let limit = N;
      for (let y1 = y0; y1 <= N && grid[y1]![x0]; y1++) {
        let x1 = x0;
        while (x1 < limit && grid[y1]![x1 + 1]) x1++;
        limit = x1;
        const w = x1 - x0;
        const h = y1 - y0;
        // A tall sliver holds a column of text badly, so wide boxes count for more.
        const score = w * h * Math.min(1, (h / (w || 1)) * 1.6);
        if (score > top) {
          top = score;
          best = [x0 / N, y0 / N, w / N, h / N];
        }
      }
    }
  }
  return best;
}

/** The part of a shape that items may use, in px from its top left. */
function room(shape: Shape): Box {
  const [x, y, w, h] =
    shape.type === "sphere"
      ? [0.15, 0.15, 0.7, 0.7]
      : (shape.type === "free" || shape.type === "sketch") && shape.points.length >= 3
        ? insideOutline(shape.points)
        : [0, 0, 1, 1];
  const margin = shape.type === "rect" ? Math.min(MARGIN[744], shape.w * 0.08, shape.h * 0.08) : 0;
  return {
    x: Math.ceil(x * shape.w + margin),
    y: Math.ceil(y * shape.h + margin),
    w: Math.max(1, Math.floor(w * shape.w - margin * 2)),
    h: Math.max(1, Math.floor(h * shape.h - margin * 2)),
  };
}

/** Stacks the rows in the middle of `box`; when they are too tall, all of them shrink together. */
function column(box: Box, rows: Row[]): Item[] {
  const wanted = rows.reduce((sum, row) => sum + row.h, GAP * (rows.length - 1));
  const scale = Math.min(1, box.h / wanted);
  const gap = Math.floor(GAP * scale);
  const heights = rows.map((row) => Math.max(1, Math.floor(row.h * scale)));
  const used = heights.reduce((sum, h) => sum + h, gap * (rows.length - 1));
  let y = box.y + Math.max(0, Math.floor((box.h - used) / 2));
  return rows.map((row, i) => {
    const w = Math.max(1, Math.min(box.w, Math.ceil(row.w)));
    const h = heights[i]!;
    const item = row.make({ x: box.x + Math.floor((box.w - w) / 2), y, w, h }, scale);
    y += h + gap;
    return item;
  });
}

/** Room for a text, estimated from its length: nothing is measured here. */
function textRow(
  id: string,
  role: "title" | "body",
  text: string,
  size: number,
  width: number,
): Row {
  const perLine = Math.max(1, Math.floor(width / (size * 0.55)));
  const lines = text
    .split("\n")
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
  return {
    w: width,
    h: Math.ceil(lines * size * (role === "title" ? 1.12 : 1.45)),
    make: (box, scale) => ({
      ...box,
      id,
      type: "text",
      role,
      text,
      font: null,
      size: Math.max(8, Math.round(size * scale)),
      color: null,
      align: "center",
      wrap: true,
      action: { type: "none" },
    }),
  };
}

function buttonRow(id: string, label: string, width: number, send = false): Row {
  return {
    w: Math.min(width, Math.max(120, label.length * 10 + 44)),
    h: BUTTON_HEIGHT,
    make: (box) => ({
      ...box,
      id,
      type: "button",
      label,
      look: "filled",
      size: "m",
      bg: null,
      fg: null,
      radius: 12,
      // Where a button leads is the person's to say; the one of a form sends it.
      action: { type: send ? "form" : "none" },
    }),
  };
}

function itemsFor(shape: Shape, result: LayoutResult, newId: () => string): Item[] {
  if (result.layout === "track" || result.layout === "stack") {
    const panels = result.panels.map((panel, i) => {
      const [bg, fg] = PANEL_COLOURS[i % PANEL_COLOURS.length]!;
      return { id: newId(), ...panel, assetId: null, bg, fg };
    });
    return [{ id: newId(), x: 0, y: 0, w: shape.w, h: shape.h, type: result.layout, panels }];
  }
  const box = room(shape);
  const titleSize = Math.round(Math.max(16, Math.min(40, box.w / 12)));
  const title = () => textRow(newId(), "title", result.title, titleSize, box.w);
  const object = (id: string, others: number, mode: "turn" | "parts"): Row => ({
    w: box.w,
    h: Math.max(96, box.h - others),
    make: (at) => ({
      ...at,
      id,
      type: "object",
      assetId: result.assetId,
      posterId: null,
      label: result.name,
      mode,
    }),
  });
  switch (result.layout) {
    case "viewer":
    case "parts": {
      const objectId = newId();
      const slider: Row = {
        w: Math.min(box.w, 320),
        h: 24,
        make: (at) => ({
          ...at,
          id: newId(),
          type: "slider",
          objectId,
          label: result.layout === "parts" ? "Take apart" : "Turn",
        }),
      };
      return column(box, [
        object(objectId, 24 + GAP, result.layout === "parts" ? "parts" : "turn"),
        slider,
      ]);
    }
    case "colour": {
      // With no model on the site the swatches still tint a shape whose background matches them.
      const objectId = newId();
      const swatches: Row = {
        w: Math.min(box.w, 240),
        h: 46,
        make: (at) => ({ ...at, id: newId(), type: "swatches", objectId, colors: result.colors }),
      };
      const heading = title();
      const rows = [heading, swatches];
      if (result.assetId) {
        rows.splice(1, 0, object(objectId, heading.h + swatches.h + GAP * 2, "turn"));
      }
      return column(box, rows);
    }
    case "form":
      return column(box, [
        title(),
        {
          w: Math.min(box.w, 480),
          h: 72,
          make: (at) => ({
            ...at,
            id: newId(),
            type: "field",
            name: "email",
            label: "Email",
            input: "email",
            required: true,
          }),
        },
        buttonRow(newId(), result.button ?? "Send", box.w, true),
      ]);
    case "hero": {
      const rows = [title()];
      if (result.body) {
        rows.push(textRow(newId(), "body", result.body, 16, Math.min(box.w, 420)));
      }
      if (result.button) rows.push(buttonRow(newId(), result.button, box.w));
      return column(box, rows);
    }
  }
}

/** One more text or button: under what is there when it fits, else in the middle. */
function added(shape: Shape, result: Extract<FillResult, { kind: "add" }>, id: string): Item {
  const box = room(shape);
  const row =
    result.item === "button"
      ? buttonRow(id, result.text, box.w)
      : textRow(id, "body", result.text, 20, Math.min(box.w, 240));
  const w = Math.min(box.w, Math.ceil(row.w));
  const h = Math.min(box.h, row.h);
  const below = Math.max(box.y, ...shape.items.map((item) => item.y + item.h + GAP));
  const y = below + h <= box.y + box.h ? below : box.y + Math.floor((box.h - h) / 2);
  return row.make({ x: box.x + Math.floor((box.w - w) / 2), y, w, h }, 1);
}

/**
 * `shape` with the answer in it. A layout replaces the items; a colour and an added item keep them.
 * `newId` names every new item and panel. An answer of `unsupported` gives `shape` back.
 */
export function applyFill(shape: Shape, result: FillResult, newId: () => string): Shape {
  switch (result.kind) {
    case "unsupported":
      return shape;
    case "fill":
      return { ...shape, fill: result.fill };
    case "add":
      return { ...shape, items: [...shape.items, added(shape, result, newId())] };
    case "layout":
      return {
        ...shape,
        name: result.name,
        fill: result.fill ?? shape.fill,
        items: itemsFor(shape, result, newId),
      };
  }
}

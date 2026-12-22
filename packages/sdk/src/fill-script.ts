import { FillRequestSchema } from "@site-builder/contract";
import type { FillRequest, FillResult } from "@site-builder/contract";
import { ApiError, ValidationError } from "./errors";

/**
 * The scripted stand-in for Claude, after the word rules of the design's prototype. No AI is called.
 */

type Layout = Extract<FillResult, { kind: "layout" }>["layout"];
type Content = Partial<Omit<Extract<FillResult, { kind: "layout" }>, "kind" | "layout">> & {
  name: string;
};

const UNSUPPORTED =
  "This prototype only knows a few requests. Try: make it dark, add a button, or a gallery.";
const NAMED_COLOURS = {
  red: "#b3261e",
  orange: "#d4440f",
  green: "#2f6b4f",
  blue: "#2747c7",
  yellow: "#e7d9a8",
  pink: "#f3d3c4",
};
const WORDS: [RegExp, Layout][] = [
  [/explod|parts|inside|apart/, "parts"],
  [/colou?r|tint|swatch/, "colour"],
  [/3d|product|viewer|turntable|spin|rotat|model/, "viewer"],
  [/stack/, "stack"],
  [/scroll|sideways|galler|carousel/, "track"],
  [/form|sign|email|contact|list/, "form"],
  [/hero|headline|title|intro/, "hero"],
];
const BY_SHAPE: Partial<Record<FillRequest["shape"]["type"], Layout>> = {
  rect: "hero",
  sphere: "viewer",
  free: "colour",
  sketch: "stack",
};
const LAYOUTS: Record<Layout, Content> = {
  hero: {
    name: "Headline",
    title: "Small enough to lose.\nLoud enough to find.",
    body: "A pocket speaker with a loop on top, made for places speakers do not usually go.",
    button: "Pre-order Mote",
  },
  viewer: { name: "Product viewer" },
  parts: { name: "Exploded view" },
  colour: {
    name: "Colour picker",
    title: "Pick your colour",
    colors: [
      { name: "Ember", hex: "#d4440f" },
      { name: "Tide", hex: "#2747c7" },
      { name: "Moss", hex: "#2f6b4f" },
      { name: "Chalk", hex: "#c9c6bc" },
    ],
    fill: "match",
  },
  form: { name: "Sign-up form", title: "Hear it first", button: "Join the list" },
  track: {
    name: "Sideways gallery",
    panels: [
      { heading: "Kitchen", text: "On the shelf, over the tap" },
      { heading: "Bike", text: "Strapped to the bars" },
      { heading: "Desk", text: "Next to the cold coffee" },
      { heading: "Beach", text: "Half buried, still playing" },
    ],
  },
  stack: {
    name: "Card stack",
    panels: [
      { heading: "Pocket it", text: "Smaller than a bar of soap." },
      { heading: "Hang it", text: "The loop fits a hook, a strap or a tent pole." },
      { heading: "Pair it", text: "Put two in a room and they split left and right." },
    ],
  },
};

/** The background a prompt asks for, or undefined when it asks for none. */
function fillIn(words: string, ink: string): string | null | undefined {
  if (/transparent|no (background|fill)/.test(words)) return null;
  if (/tint|match/.test(words)) return "match";
  if (/\b(dark|darker|black)\b/.test(words)) return ink;
  if (/\b(light|lighter|white)\b/.test(words)) return "#ffffff";
  if (!/background|fill|make it/.test(words)) return undefined;
  return Object.entries(NAMED_COLOURS).find(([name]) =>
    new RegExp(`\\b${name}\\b`).test(words),
  )?.[1];
}

function answer({ prompt, shape, theme, assets }: FillRequest): FillResult {
  const words = prompt.toLowerCase();
  const had = shape.items.length > 0;
  if (!/headline|hero/.test(words)) {
    if (/add\b.*button/.test(words) || (had && /button/.test(words))) {
      return { kind: "add", item: "button", text: "Button" };
    }
    if (/add\b.*(text|title|paragraph)/.test(words)) {
      return { kind: "add", item: "text", text: "Type here" };
    }
  }
  const fill = fillIn(words, theme.colors.ink);
  const named = WORDS.find(([pattern]) => pattern.test(words))?.[1];
  // "tint" and "match" also name the colour layout: a filled shape asked for them only changes colour.
  const wantsLayout = fill === undefined || !had || /picker|gallery|form|headline|3d/.test(words);
  const layout = wantsLayout ? (named ?? (had ? undefined : BY_SHAPE[shape.type])) : undefined;
  // A colour alone ("make it dark") changes the colour, of an empty shape too.
  if (fill !== undefined && (!named || !wantsLayout)) return { kind: "fill", fill };
  if (!layout) return { kind: "unsupported", reason: UNSUPPORTED };
  const content = LAYOUTS[layout];
  const threeD = layout === "viewer" || layout === "parts" || layout === "colour";
  return {
    kind: "layout",
    layout,
    title: "",
    body: "",
    button: null,
    assetId: (threeD && assets.find((asset) => asset.kind === "model")?.id) || null,
    panels: [],
    colors: [],
    ...content,
    fill: fill ?? content.fill ?? null,
  };
}

/** Resolves after `ms`, or rejects as soon as `signal` aborts. */
const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException("The fill was stopped.", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });

/**
 * `fillShape` for the local adapters: an answer after a short delay. The prompt `demo error` fails,
 * so the studio's error state can be tried.
 */
export async function scriptedFill(
  request: FillRequest,
  signal?: AbortSignal,
  delayMs = 1200,
): Promise<FillResult> {
  const parsed = FillRequestSchema.safeParse(request);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues.map((i) => ({ pointer: `/${i.path.join("/")}`, detail: i.message })),
    );
  }
  await wait(delayMs, signal);
  if (parsed.data.prompt.toLowerCase() === "demo error") {
    throw new ApiError(502, { title: "Claude could not answer. Try again." });
  }
  return answer(parsed.data);
}

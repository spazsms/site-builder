import { UploadError } from "./upload";

/** Drawing elements only: no script, style, foreignObject, image, use, animate or anything unknown. */
const ELEMENTS = new Set([
  "svg",
  "g",
  "defs",
  "title",
  "desc",
  "path",
  "circle",
  "ellipse",
  "rect",
  "line",
  "polyline",
  "polygon",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
]);

/** Plain geometry and paint. No `style`, no `on*` handlers, no `xlink:href`. */
const ATTRIBUTES = new Set([
  "viewBox",
  "preserveAspectRatio",
  "width",
  "height",
  "x",
  "y",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x1",
  "y1",
  "x2",
  "y2",
  "fx",
  "fy",
  "points",
  "d",
  "transform",
  "id",
  "opacity",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stop-color",
  "stop-opacity",
  "offset",
  "gradientUnits",
  "gradientTransform",
  "clip-path",
  "clip-rule",
]);

const NAMESPACE = "http://www.w3.org/2000/svg";
const TAG = /<(\/?)([A-Za-z][\w-]*)((?:\s+[^\s=/>"'<]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITY = /&(amp|lt|gt|quot|apos);/g;

const refuse = (why: string) => new UploadError(415, `The SVG is not accepted: ${why}.`);
const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The five XML entities are the only ones allowed, so nothing can expand into anything else. */
function decode(value: string) {
  if (/&/.test(value.replace(ENTITY, ""))) throw refuse("it uses an entity");
  return value.replace(ENTITY, (_, name: string) => {
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[name]!;
  });
}

/** A paint or clip value may only point inside the file: `url(#id)`. */
const safe = (value: string) => !/url\(/i.test(value) || /^\s*url\(\s*#[\w-]+\s*\)\s*$/.test(value);

/** True when the bytes read as an SVG document: an optional BOM, XML declaration and comments, then `<svg`. */
export function looksLikeSvg(bytes: Uint8Array) {
  const head = new TextDecoder().decode(bytes.subarray(0, 1024)).replace(/^\uFEFF/, "");
  return /^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/.test(head);
}

/**
 * Rebuilds an SVG from an allowlist. It keeps drawing elements and their plain attributes and throws
 * for anything else: a script, event handler, external reference, DOCTYPE, entity, CDATA, foreign
 * element, malformed tag or second root. The output is written by this function, not copied.
 */
export function sanitizeSvg(bytes: Uint8Array): Uint8Array {
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw refuse("it is not UTF-8 text");
  }
  source = source
    .replace(/^\uFEFF/, "")
    .replace(/^\s*<\?xml[^>]*\?>/, "")
    .replace(/<!--(?:(?!-->)[\s\S])*-->/g, "");
  if (/<[!?]|\]\]>/.test(source)) throw refuse("it has a DOCTYPE, CDATA or processing instruction");

  const out: string[] = [];
  const open: string[] = [];
  let roots = 0;
  let at = 0;
  while (at < source.length) {
    if (source[at] !== "<") {
      const end = source.indexOf("<", at);
      const text = source.slice(at, end === -1 ? undefined : end);
      at += text.length;
      if (!text.trim()) continue;
      if (!["title", "desc"].includes(open.at(-1) ?? "")) throw refuse("it has loose text");
      out.push(escape(decode(text)));
      continue;
    }
    TAG.lastIndex = at;
    const tag = TAG.exec(source);
    if (!tag) throw refuse("a tag is malformed");
    at = TAG.lastIndex;
    const closing = tag[1]!;
    const name = tag[2]!;
    const raw = tag[3] ?? "";
    const selfClosing = tag[4]!;
    if (!ELEMENTS.has(name)) throw refuse(`<${name}> is not allowed`);
    if (closing) {
      if (open.pop() !== name) throw refuse("tags are not balanced");
      out.push(`</${name}>`);
      continue;
    }
    if (open.length === 0 && (name !== "svg" || roots++ > 0)) {
      throw refuse("it needs one <svg> root");
    }
    if (open.length > 0 && name === "svg") throw refuse("<svg> inside <svg> is not allowed");
    const attrs: string[] = [];
    for (const [, key, double, single] of raw.matchAll(ATTRIBUTE)) {
      const value = decode(double ?? single ?? "");
      const keep =
        (key === "xmlns" && value === NAMESPACE) || (ATTRIBUTES.has(key!) && safe(value));
      if (!keep) {
        // An unknown attribute is dropped, but one that acts or points outside the file is refused.
        if (/^on/i.test(key!) || /^(xlink:)?href$/.test(key!) || !safe(value)) {
          throw refuse(`${key} is not allowed`);
        }
        continue;
      }
      attrs.push(`${key}="${escape(value)}"`);
    }
    out.push(`<${[name, ...attrs].join(" ")}${selfClosing ? "/" : ""}>`);
    if (!selfClosing) open.push(name);
  }
  if (roots !== 1 || open.length > 0) throw refuse("it needs one complete <svg> root");
  return new TextEncoder().encode(out.join(""));
}

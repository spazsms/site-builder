// A document made hostile on purpose, for the tests that prove an editor cannot turn a prop into an
// attack: text that looks like markup, links that run script, a huge string. No imports, so a
// Playwright spec can load it as well as a Vitest test.

/** Props that hold text a visitor reads (the rest are ids, enums and field names). */
const TEXT_KEYS = new Set([
  "answer",
  "badge",
  "body",
  "brand",
  "description",
  "eyebrow",
  "features",
  "heading",
  "items",
  "label",
  "note",
  "price",
  "question",
  "submitLabel",
  "successMessage",
  "suffix",
  "text",
  "title",
  "value",
]);

/** Markup an attacker would type into a text prop. Each sets `window.__p` if it ever runs, and each
 *  fits the shortest limit among the blocks (24 characters). */
export const PAYLOADS = ["<script>__p=1</script>", "<img onerror=__p=1>", '"><svg onload=__p=1>'];
/** For a prop with a limit of 12 characters (a counter's suffix). */
const SHORT_PAYLOAD = "<i onload=1>";

interface DocumentLike {
  pages: { sections: { props: Record<string, unknown> }[] }[];
}

/** A copy of the document with `change` applied to every prop value, with its key. */
function mapProps<T extends DocumentLike>(
  doc: T,
  change: (key: string, value: string, index: number) => string,
): T {
  let index = 0;
  const walk = (value: unknown, key: string): unknown => {
    if (typeof value === "string") return change(key, value, index++);
    if (Array.isArray(value)) return value.map((item) => walk(item, key));
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k)]));
    }
    return value;
  };
  const copy = structuredClone(doc);
  for (const page of copy.pages) {
    for (const section of page.sections) section.props = walk(section.props, "") as never;
  }
  return copy;
}

/** Every text prop holds markup. The document is still valid: it must show as plain text. */
export function withHostileText<T extends DocumentLike>(doc: T): T {
  return mapProps(doc, (key, value, i) =>
    TEXT_KEYS.has(key)
      ? key === "suffix"
        ? SHORT_PAYLOAD
        : PAYLOADS[i % PAYLOADS.length]!
      : value,
  );
}

export const UNSAFE_LINKS = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  " javascript:alert(1)",
  "\tjavascript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "vbscript:msgbox(1)",
  "//evil.example/x",
];

/** Every link is an unsafe one (the document must be refused). */
export function withHostileLinks<T extends DocumentLike>(doc: T): T {
  return mapProps(doc, (key, value, i) =>
    key === "href" ? UNSAFE_LINKS[i % UNSAFE_LINKS.length]! : value,
  );
}

/** The first heading is `length` characters long. */
export function withHugeText<T extends DocumentLike>(doc: T, length: number): T {
  let done = false;
  return mapProps(doc, (key, value) => {
    if (key !== "heading" || done) return value;
    done = true;
    return "x".repeat(length);
  });
}

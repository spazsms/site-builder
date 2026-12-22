import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HostMessageSchema, PreviewMessageSchema } from "../packages/editor-kit/src/messages.ts";

const root = path.resolve(import.meta.dirname, "..");

describe("the bridge is the only door", () => {
  // Every window message must pass the bridge's origin, source and schema checks (packages/editor-kit/src/bridge.test.ts).
  it("no other source file posts or listens for window messages", () => {
    const files = globSync(
      ["apps/*/{app,scripts}/**/*.{ts,tsx}", "packages/*/{src,server}/**/*.{ts,tsx}"],
      {
        cwd: root,
        exclude: (name) => name === "node_modules" || name === "build" || name === ".react-router",
      },
    ).filter(
      (file) =>
        !file.endsWith(".test.ts") &&
        !file.endsWith(".test.tsx") &&
        !file.includes("editor-kit/src/bridge.ts"),
    );
    expect(files.length).toBeGreaterThan(100);
    const offenders = files.filter((file) =>
      /\.postMessage\(|addEventListener\(\s*["']message["']|\.onmessage\b|new BroadcastChannel\(/.test(
        readFileSync(path.join(root, file), "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
  });

  // A message the schema allows but nobody handles is a door with nothing behind it.
  it("every studio message has a handler in the preview, and every preview message in the studio", () => {
    const typesOf = (schema: { options: { shape: { type: { value: string } } }[] }) =>
      schema.options.map((option) => option.shape.type.value);
    const read = (file: string) => readFileSync(path.join(root, file), "utf8");
    const preview = read("apps/site/app/routes/preview.tsx");
    const studio = [
      "apps/studio/app/components/preview-pane.tsx",
      "apps/studio/app/canvas/canvas-preview.tsx",
    ]
      .map(read)
      .join("\n");
    const handled = (source: string, type: string) =>
      new RegExp(`message\\.type\\s*(===|!==)\\s*"${type}"`).test(source);
    expect(typesOf(HostMessageSchema).filter((type) => !handled(preview, type))).toEqual([]);
    // The studio handles the answers: `ready` in both panes, the rest where the camera and scroll are read.
    expect(typesOf(PreviewMessageSchema).filter((type) => !handled(studio, type))).toEqual([]);
  });
});

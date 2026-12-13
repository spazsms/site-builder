import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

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
});

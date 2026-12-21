import { describe, expect, it } from "vitest";
import { buildCsp, headersFile } from "./headers";

describe("buildCsp", () => {
  const hash = "'sha256-abc='";
  const csp = buildCsp({ hashes: [hash], formOrigin: "https://api.example.com" });

  it("is strict: no unsafe-inline for scripts, no eval, no plugins, no framing", () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain(`script-src 'self' ${hash} 'wasm-unsafe-eval'`);
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("plays video from the site itself and nowhere else", () => {
    expect(csp).toContain("media-src 'self';");
    expect(csp).not.toMatch(/media-src[^;]*(https?:|\*)/);
  });

  it("lets the page call only itself and the form backend", () => {
    expect(csp).toContain("connect-src 'self' https://api.example.com;");
    expect(buildCsp({ hashes: [] })).toContain("connect-src 'self';");
  });

  it("leaves frame-ancestors out of a meta policy", () => {
    expect(buildCsp({ hashes: [], meta: true })).not.toContain("frame-ancestors");
  });
});

describe("headersFile", () => {
  it("sets the policy on every path, never caches documents, and caches hashed assets for a year", () => {
    const file = headersFile(buildCsp({ hashes: [] }), ["/", "/specs", "/specs.data"]);
    expect(file).toMatch(/^\/\*\n {2}Content-Security-Policy: default-src/);
    expect(file).toContain("X-Content-Type-Options: nosniff");
    expect(file).toContain("Referrer-Policy: strict-origin-when-cross-origin");
    expect(file).toContain("Permissions-Policy: camera=()");
    expect(file).toMatch(/\/specs\.data\n {2}Cache-Control: no-cache\n/);
    expect(file).toMatch(/\/assets\/\*\n {2}Cache-Control: public, max-age=31536000, immutable/);
    expect(file.match(/Cache-Control/g)).toHaveLength(4);
  });
});

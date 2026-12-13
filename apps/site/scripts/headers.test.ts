import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildCsp,
  headersFile,
  inlineScriptHashes,
  nginxConf,
  originOf,
  withMetaCsp,
} from "./headers";

const hash = (text: string) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

describe("inlineScriptHashes", () => {
  it("hashes the exact text of each inline script, once, and skips files and empty tags", () => {
    const html = `<script>a()</script><script src="/x.js"></script><script type="module"> b() </script><script>a()</script><script></script>`;
    expect(inlineScriptHashes(html)).toEqual([hash("a()"), hash(" b() ")]);
  });
});

describe("buildCsp", () => {
  const csp = buildCsp({ hashes: [hash("a()")], formOrigin: "https://api.example.com" });

  it("is strict: no unsafe-inline for scripts, no eval, no plugins, no framing", () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain(`script-src 'self' ${hash("a()")} 'wasm-unsafe-eval'`);
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("lets the page call only itself and the form backend", () => {
    expect(csp).toContain("connect-src 'self' https://api.example.com;");
    expect(buildCsp({ hashes: [] })).toContain("connect-src 'self';");
  });

  it("leaves frame-ancestors out of a meta policy", () => {
    expect(buildCsp({ hashes: [], meta: true })).not.toContain("frame-ancestors");
  });
});

describe("the header files", () => {
  const csp = buildCsp({ hashes: [hash("a()")] });

  it("_headers sets the policy on every path and caches hashed assets for a year", () => {
    const file = headersFile(csp, ["/", "/specs", "/specs.data"]);
    expect(file).toMatch(/^\/\*\n {2}Content-Security-Policy: default-src/);
    expect(file).toContain("X-Content-Type-Options: nosniff");
    expect(file).toContain("Referrer-Policy: strict-origin-when-cross-origin");
    expect(file).toContain("Permissions-Policy: camera=()");
    expect(file).toMatch(/\/specs\.data\n {2}Cache-Control: no-cache\n/);
    expect(file.match(/Cache-Control/g)).toHaveLength(4);
    expect(file).toMatch(/\/assets\/\*\n {2}Cache-Control: public, max-age=31536000, immutable/);
  });

  it("the nginx include sets the same headers and repeats them where nginx would drop them", () => {
    const conf = nginxConf(csp);
    expect(conf).toContain(`add_header Content-Security-Policy "${csp}" always;`);
    expect(conf).toMatch(
      /location \/assets\/ \{[\s\S]*immutable[\s\S]*Content-Security-Policy[\s\S]*\}/,
    );
  });
});

describe("withMetaCsp", () => {
  it("puts the policy first in <head>, with quotes escaped", () => {
    const html = withMetaCsp('<html><head><meta charSet="utf-8"/></head></html>', "a 'b'; c");
    expect(html).toBe(
      '<html><head><meta http-equiv="Content-Security-Policy" content="a \'b\'; c"/><meta charSet="utf-8"/></head></html>',
    );
    expect(() => withMetaCsp("<p>no head</p>", "x")).toThrow(/no <head>/);
  });
});

describe("originOf", () => {
  it("keeps the origin of a url and drops anything else", () => {
    expect(originOf("https://abc.supabase.co/functions/v1")).toBe("https://abc.supabase.co");
    expect(originOf("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321");
    expect(originOf("")).toBeUndefined();
    expect(originOf("not a url")).toBeUndefined();
  });
});

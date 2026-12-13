import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  commonHeaders,
  headersFile,
  inlineScriptHashes,
  nginxConf,
  originOf,
  policy,
  withMetaCsp,
} from "./index.ts";

const hash = (text: string) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

describe("inlineScriptHashes", () => {
  it("hashes the exact text of each inline script, once, and skips files and empty tags", () => {
    const html = `<script>a()</script><script src="/x.js"></script><script type="module"> b() </script><script>a()</script><script></script>`;
    expect(inlineScriptHashes(html)).toEqual([hash("a()"), hash(" b() ")]);
  });

  it("stays fast on repeated tags with no `>`, and skips <scripts>", () => {
    const start = performance.now();
    expect(inlineScriptHashes("<script".repeat(50_000))).toEqual([]);
    expect(inlineScriptHashes("<script>a".concat("</script".repeat(50_000)))).toEqual([]);
    expect(performance.now() - start).toBeLessThan(500);
    expect(inlineScriptHashes("<scripts>a()</scripts>")).toEqual([]);
  });

  it("finds tags in any case and closing tags with spaces", () => {
    expect(inlineScriptHashes("<SCRIPT>a()</SCRIPT ><Script>b()</script\t\n bar>")).toEqual([
      hash("a()"),
      hash("b()"),
    ]);
  });
});

describe("policy", () => {
  it("joins directives with their sources", () => {
    expect(policy({ "default-src": ["'self'"], "object-src": ["'none'"] })).toBe(
      "default-src 'self'; object-src 'none'",
    );
  });
});

describe("headersFile", () => {
  it("writes one block per rule, with indented headers", () => {
    expect(
      headersFile([
        { path: "/*", headers: [["X-A", "1"]] },
        { path: "/assets/*", headers: [["Cache-Control", "immutable"]] },
      ]),
    ).toBe("/*\n  X-A: 1\n\n/assets/*\n  Cache-Control: immutable\n");
  });
});

describe("nginxConf", () => {
  const csp = "default-src 'self'";

  it("sets every common header, and repeats them where nginx would drop them", () => {
    const conf = nginxConf(csp);
    for (const [name] of commonHeaders(csp)) expect(conf).toContain(`add_header ${name} `);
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

  it("skips <header>, matches <HEAD>, and stays fast on repeated <head", () => {
    expect(withMetaCsp("<header></header><HEAD lang=a></HEAD>", "x")).toMatch(
      /<HEAD lang=a><meta [^>]*\/><\/HEAD>/,
    );
    const start = performance.now();
    expect(() => withMetaCsp("<head".repeat(50_000), "x")).toThrow(/no <head>/);
    expect(performance.now() - start).toBeLessThan(500);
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

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allowed, checkLicenses, EXCEPTIONS, type Lockfile } from "./licenses-check.ts";

const lock = (packages: Lockfile["packages"]): Lockfile => ({ packages });

describe("licence audit", () => {
  it("reads SPDX expressions", () => {
    expect(allowed("MIT")).toBe(true);
    expect(allowed("(MIT OR GPL-3.0)")).toBe(true);
    expect(allowed("MIT AND GPL-3.0")).toBe(false);
    expect(allowed("GPL-3.0-only")).toBe(false);
    expect(allowed("AGPL-3.0")).toBe(false);
    expect(allowed("UNKNOWN")).toBe(false);
  });

  it("fails on a production package outside the allowlist, ignores dev and linked ones", () => {
    const { problems } = checkLicenses(
      lock({
        "": {},
        "node_modules/a": { version: "1.0.0", license: "MIT" },
        "node_modules/gsap": { version: "3.0.0", license: "Standard 'no charge' license" },
        "node_modules/b": { version: "1.0.0", license: "GPL-3.0-only" },
        "node_modules/dev-only": { version: "1.0.0", license: "GPL-3.0-only", dev: true },
        "node_modules/@site-builder/ui": { link: true },
      }),
      "",
    );
    expect(problems).toEqual([
      "gsap@3.0.0: Standard 'no charge' license is not allowed",
      "b@1.0.0: GPL-3.0-only is not allowed",
    ]);
  });

  it("allows an exception only when NOTICE explains it", () => {
    const packages = {
      "node_modules/x/node_modules/isbot": { version: "5.0.0", license: "Unlicense" },
    };
    expect(checkLicenses(lock(packages), "").problems).toHaveLength(1);
    expect(checkLicenses(lock(packages), "isbot: public domain").problems).toEqual([]);
  });

  it("passes on this repository's lockfile", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const file = (name: string) => readFileSync(path.join(root, name), "utf8");
    const { problems } = checkLicenses(
      JSON.parse(file("package-lock.json")) as Lockfile,
      file("NOTICE"),
    );
    expect(problems).toEqual([]);
    for (const { notice } of EXCEPTIONS) expect(file("NOTICE")).toContain(notice);
  });
});

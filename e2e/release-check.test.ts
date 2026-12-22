import { describe, expect, it } from "vitest";
import { formatTable, GATES, median, stripAnsi } from "./release-check.ts";

const gate = (name: string) => GATES.find((g) => g.name === name)!;

describe("release-check", () => {
  it("reads each gate's number from its output", () => {
    const vitest = "\u001b[1m Tests \u001b[22m 24 passed (24)\n Tests  17 passed (17)\n";
    expect(gate("check").number(stripAnsi(vitest))).toBe("41 tests");
    expect(gate("build").number("Tasks:    13 successful, 13 total")).toBe("13 tasks");
    expect(gate("e2e:site").number("  3 skipped\n  39 passed (1.1m)")).toBe("39 passed");
    expect(gate("e2e:canvas").number("  19 passed\n  7 passed")).toBe("26 passed");
    expect(gate("size").number("  total  166.0 KB  83%\n  total  120.5 KB  60%")).toContain("166");
    expect(gate("licenses").number("319 production packages\n licences ok")).toBe(
      "319 packages checked",
    );
    expect(gate("audit").number("found 0 vulnerabilities")).toBe("0 vulnerabilities");
    expect(gate("format:check").number("[warn] a.ts\n[warn] Code style issues found")).toBe(
      "1 files to format",
    );
  });

  it("takes the median of an even and an odd list", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it("prints a row for every gate and the fix for a red one", () => {
    const table = formatTable([
      { gate: "check", result: "pass", number: "41 tests" },
      { gate: "build", result: "FAIL", number: "? tasks", fix: "Fix the build error." },
      { gate: "size", result: "not run", number: "-" },
    ]);
    expect(table).toMatch(/check\s+pass\s+41 tests/);
    expect(table).toMatch(/size\s+not run/);
    expect(table).toContain("Fix build: Fix the build error.");
  });
});

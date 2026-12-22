// `npm run release-check`: every release gate in order, stopping at the first red, then one table
// (gate, result, number) with what to fix. Adds the Supabase gates when the local stack is up.
// The release-check skill (.claude/skills/release-check) says how to act on the table.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const LOGS = path.join(root, "release-check-logs");

export interface Gate {
  name: string;
  command: string[];
  /** What the run measured, read from its output. */
  number: (output: string) => string;
  fix: string;
}

// eslint-disable-next-line no-control-regex
export const stripAnsi = (text: string) => text.replace(/\u001b\[[0-9;]*m/g, "");
const sum = (output: string, pattern: RegExp) =>
  [...output.matchAll(pattern)].reduce((total, match) => total + Number(match[1]), 0);
const first = (output: string, pattern: RegExp) => pattern.exec(output)?.[1];

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** The worst page's median LCP and performance score, from the reports `npm run lhci` wrote. */
export function lighthouseNumber(resultsDir = path.join(root, "e2e/results/lhci")): string {
  const pages = new Map<string, { lcp: number[]; score: number[] }>();
  for (const template of readdirSync(resultsDir)) {
    const reports = path.join(resultsDir, template, "reports");
    for (const file of readdirSync(reports).filter((name) => name.endsWith(".report.json"))) {
      const lhr = JSON.parse(readFileSync(path.join(reports, file), "utf8")) as {
        finalUrl: string;
        audits: Record<string, { numericValue: number }>;
        categories: { performance: { score: number } };
      };
      const key = `${template} ${new URL(lhr.finalUrl).pathname}`;
      const page = pages.get(key) ?? { lcp: [], score: [] };
      page.lcp.push(lhr.audits["largest-contentful-paint"]!.numericValue);
      page.score.push(lhr.categories.performance.score);
      pages.set(key, page);
    }
  }
  const medians = [...pages.values()].map((page) => ({
    lcp: median(page.lcp),
    score: median(page.score),
  }));
  if (medians.length === 0) return "no reports";
  return `LCP ${Math.round(Math.max(...medians.map((m) => m.lcp)))} ms, performance ${Math.min(...medians.map((m) => m.score)).toFixed(2)} (worst page median)`;
}

const playwright = (output: string) => `${sum(output, /(\d+) passed/g)} passed`;
const SUPABASE_FIX =
  "Start the local stack first: npm run start -w backends/supabase. A red row is a backend or adapter bug, not a test to loosen.";

export const GATES: Gate[] = [
  {
    name: "check",
    command: ["npm", "run", "check"],
    number: (o) => `${sum(o, /Tests\s+(\d+) passed/g)} tests`,
    fix: "Lint, typecheck or unit test failure: fix the code at the cause (no disable comments).",
  },
  {
    name: "format:check",
    command: ["npm", "run", "format:check"],
    number: (o) => `${(o.match(/^\[warn\] (?!Code style)/gm) ?? []).length} files to format`,
    fix: "Run npx prettier --write on the files listed.",
  },
  {
    name: "build",
    command: ["npm", "run", "build"],
    number: (o) => `${first(o, /Tasks:\s+(\d+) successful/) ?? "?"} tasks`,
    fix: "Fix the build error shown in the log.",
  },
  {
    name: "e2e:site",
    command: ["npm", "run", "e2e:site"],
    number: playwright,
    fix: "A site spec failed: open e2e/results and the screenshots; fix the block, not the test, unless the spec is wrong.",
  },
  {
    name: "e2e:export",
    command: ["npm", "run", "e2e:export"],
    number: playwright,
    fix: "The export or a site spec on the export failed: check the file the page loaded from elsewhere, or a missing asset.",
  },
  {
    name: "e2e:canvas",
    command: ["npm", "run", "e2e:canvas"],
    number: playwright,
    fix: "A canvas page failed on its export: open e2e/results and the screenshots; fix packages/canvas, not the test.",
  },
  {
    name: "e2e:studio",
    command: ["npm", "run", "e2e:studio"],
    number: playwright,
    fix: "A studio spec or the phase 2 gate failed: read the failing step in the log.",
  },
  {
    name: "size",
    command: ["npm", "run", "size"],
    number: (o) => {
      const totals = [...o.matchAll(/^\s+total\s+([\d.]+) KB/gm)].map((m) => Number(m[1]));
      return totals.length > 0
        ? `initial JS ${Math.max(...totals)} KB gzip (limit 200)`
        : "no table";
    },
    fix: "Lazy-load what the FAIL lines name (three.js out of the first files), or optimise the model or texture.",
  },
  {
    name: "lhci",
    command: ["npm", "run", "lhci"],
    number: () => lighthouseNumber(),
    fix: "Open e2e/results/lhci/<template>/reports/*.report.html for the failed audit; fix the page, not the budget.",
  },
  {
    name: "licenses",
    command: ["npm", "run", "licenses"],
    number: (o) => `${first(o, /(\d+) production packages/) ?? "?"} packages checked`,
    fix: "Replace the dependency the FAIL line names. A licence outside the allowlist needs an exception in e2e/licenses-check.ts and a paragraph in NOTICE, with the reason.",
  },
  {
    name: "audit",
    command: ["npm", "audit", "--omit=dev"],
    number: (o) =>
      `${first(o, /found (\d+) vulnerabilities/) ?? first(o, /(\d+) \w+ severity/) ?? "0"} vulnerabilities`,
    fix: "Update the dependency (npm audit fix), or record why a finding is accepted.",
  },
];

/** Gates that need the local Supabase stack. */
export const SUPABASE_GATES: Gate[] = [
  {
    name: "e2e:supabase",
    command: ["npm", "run", "e2e:supabase"],
    number: playwright,
    fix: SUPABASE_FIX,
  },
  {
    name: "conformance",
    command: ["npm", "run", "conformance", "--", "--adapter=supabase"],
    number: (o) => `${sum(o, /Tests\s+(\d+) passed/g)} tests`,
    fix: SUPABASE_FIX,
  },
];

export interface Result {
  gate: string;
  result: "pass" | "FAIL" | "not run" | "skipped";
  number: string;
  fix?: string;
}

export function formatTable(results: Result[]): string {
  const width = Math.max(...results.map((r) => r.gate.length), 4);
  const lines = [`${"gate".padEnd(width)}  result   number`];
  for (const r of results) {
    lines.push(`${r.gate.padEnd(width)}  ${r.result.padEnd(7)}  ${r.number}`);
  }
  for (const r of results.filter((r) => r.fix)) lines.push(`\nFix ${r.gate}: ${r.fix}`);
  return lines.join("\n");
}

function runGate(gate: Gate): Promise<{ status: number; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(gate.command[0]!, gate.command.slice(1), {
      cwd: root,
      env: { ...process.env, FORCE_COLOR: "0" },
    });
    let output = "";
    const collect = (chunk: Buffer) => (output += chunk.toString());
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.on("close", (status) => resolve({ status: status ?? 1, output: stripAnsi(output) }));
  });
}

function supabaseIsUp(): boolean {
  const status = spawnSync("supabase", ["status", "-o", "json"], {
    cwd: path.join(root, "backends/supabase"),
    stdio: "ignore",
  });
  return status.status === 0;
}

if (process.argv[1] === import.meta.filename) {
  mkdirSync(LOGS, { recursive: true });
  const up = supabaseIsUp();
  const results: Result[] = [];
  let red = false;
  for (const gate of [...GATES, ...SUPABASE_GATES]) {
    const needsStack = SUPABASE_GATES.includes(gate);
    if (needsStack && !up) {
      results.push({ gate: gate.name, result: "skipped", number: "local Supabase is not running" });
      continue;
    }
    if (red) {
      results.push({ gate: gate.name, result: "not run", number: "-" });
      continue;
    }
    process.stderr.write(`release-check: ${gate.name} ...\n`);
    const { status, output } = await runGate(gate);
    writeFileSync(path.join(LOGS, `${gate.name.replace(/\W/g, "-")}.log`), output);
    const number = gate.number(output);
    if (status === 0) results.push({ gate: gate.name, result: "pass", number });
    else {
      red = true;
      results.push({ gate: gate.name, result: "FAIL", number, fix: gate.fix });
      process.stderr.write(`${output.split("\n").slice(-30).join("\n")}\n`);
    }
  }
  process.stdout.write(`\n${formatTable(results)}\n\nLogs: release-check-logs/<gate>.log\n`);
  process.exit(red ? 1 : 0);
}

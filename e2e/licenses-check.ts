// Licence audit of the production dependencies, read from package-lock.json (npm records each
// package's `license` there, and marks packages only dev tools use with `dev: true`).
// Allowlisted licences pass. Anything else must be a named exception that NOTICE explains.

export const ALLOWED = [
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0",
  "0BSD",
  "CC0-1.0",
  "BlueOak-1.0.0",
];

export interface Exception {
  name: RegExp;
  /** Matched against the package's licence expression, `UNKNOWN` when it has none. */
  license: RegExp;
  /** Must appear in NOTICE, where the reason is written down. */
  notice: string;
}

export const EXCEPTIONS: Exception[] = [
  { name: /^@img\/sharp-/, license: /LGPL/, notice: "libvips" },
  { name: /^lightningcss/, license: /^MPL-2\.0$/, notice: "lightningcss" },
  { name: /^@fontsource-variable\//, license: /^OFL-1\.1$/, notice: "Fontsource" },
  { name: /^isbot$/, license: /^Unlicense$/, notice: "isbot" },
  { name: /^webgl-constants$/, license: /^UNKNOWN$/, notice: "webgl-constants" },
];

interface LockPackage {
  version?: string;
  license?: string;
  dev?: boolean;
  link?: boolean;
}

export interface Lockfile {
  packages: Record<string, LockPackage>;
}

/** True when an SPDX expression is covered: `A OR B` needs one side, `A AND B` needs both. */
export function allowed(expression: string): boolean {
  return expression
    .replace(/[()]/g, "")
    .split(/\s+OR\s+/)
    .some((choice) => choice.split(/\s+AND\s+/).every((id) => ALLOWED.includes(id.trim())));
}

export function checkLicenses(lock: Lockfile, notice: string) {
  const counts = new Map<string, number>();
  const problems: string[] = [];
  for (const [key, pkg] of Object.entries(lock.packages)) {
    if (!key.includes("node_modules/") || pkg.link || pkg.dev) continue;
    const name = key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
    const license = pkg.license ?? "UNKNOWN";
    counts.set(license, (counts.get(license) ?? 0) + 1);
    if (allowed(license)) continue;
    const exception = EXCEPTIONS.find((e) => e.name.test(name) && e.license.test(license));
    if (!exception) problems.push(`${name}@${pkg.version ?? "?"}: ${license} is not allowed`);
    else if (!notice.includes(exception.notice))
      problems.push(
        `${name}: ${license} is an exception, but NOTICE does not mention ${exception.notice}`,
      );
  }
  return { counts, problems };
}

export function formatReport({ counts, problems }: ReturnType<typeof checkLicenses>): string {
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const rows = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([license, n]) => `  ${String(n).padStart(4)}  ${license}`);
  return [
    `${total} production packages`,
    ...rows,
    ...problems.map((problem) => `FAIL ${problem}`),
    problems.length === 0 ? "licences ok" : `${problems.length} problem(s)`,
  ].join("\n");
}

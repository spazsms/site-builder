// `npm run licenses`: fails when a production dependency has a licence outside the allowlist
// and is not an exception that NOTICE explains. See e2e/licenses-check.ts.
import { readFileSync } from "node:fs";
import path from "node:path";
import { checkLicenses, formatReport, type Lockfile } from "./licenses-check.ts";

const root = path.resolve(import.meta.dirname, "..");
const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8")) as Lockfile;
const result = checkLicenses(lock, readFileSync(path.join(root, "NOTICE"), "utf8"));
console.log(formatReport(result));
process.exit(result.problems.length > 0 ? 1 : 0);

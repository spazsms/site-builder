// `npm run size [-- <template-id>...]`: the size gates on the export of every starter template.
// Initial JS under 200 KB gzip with no three.js in it, every model under 5 MB, no texture over
// 2048 px, every asset with a license string. Prints a table per template; exits 1 on a problem.
import path from "node:path";
import { checkExport, formatReport } from "./size-check.ts";
import { exportPublished, publishJsonFile, readTemplate, templateIds } from "./templates.ts";

const wanted = process.argv.slice(2);
let failed = false;
for (const id of wanted.length > 0 ? wanted : templateIds()) {
  const dir = path.join(import.meta.dirname, "results/size", id);
  await publishJsonFile(id, path.join(dir, "data"));
  if (exportPublished("json-file", path.join(dir, "site"), path.join(dir, "data")) !== 0) {
    process.exit(1);
  }
  const report = await checkExport(path.join(dir, "site"), readTemplate(id));
  process.stdout.write(`\n== size: ${id} ==${formatReport(report)}\n\n`);
  for (const problem of report.problems) console.error(`FAIL ${id}: ${problem}`);
  if (report.problems.length > 0) failed = true;
}
process.exit(failed ? 1 : 0);

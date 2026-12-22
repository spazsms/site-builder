---
name: release-check
description: Run every Site Builder release gate in order (check, format, build, site, export, canvas and studio e2e, size, Lighthouse CI, npm audit, plus the Supabase gates when the local stack is up), stop at the first red and print one table of gate, result and number with what to fix. Use before opening a pull request that ships, before a release, when asked to "run the gates", "release-check" or "is this ready to ship".
---

# Release check

One command runs every quality gate from docs/PLAN.md ("Quality bar") and prints one table. A pull request that turns a row red does not merge.

## Run it

```bash
npm run release-check
```

It takes 10 to 20 minutes (three Playwright suites, a Lighthouse run per page). Run it in the background and read the table at the end. Logs for every gate are in `release-check-logs/<gate>.log` (git-ignored). The script is `e2e/release-check.ts`; its unit tests are `e2e/release-check.test.ts`.

## The gates, in order

| Gate | Command | Number in the table | Limit |
| --- | --- | --- | --- |
| check | `npm run check` | unit tests passed | lint, typecheck and tests green |
| format:check | `npm run format:check` | files to format | 0 |
| build | `npm run build` | tasks built | all |
| e2e:site | `npm run e2e:site` | specs passed | all, every scene viewpoint on desktop and phone |
| e2e:export | `npm run e2e:export` | specs passed | all, on a static export |
| e2e:canvas | `npm run e2e:canvas` | specs passed | all, on exports of canvas pages |
| e2e:studio | `npm run e2e:studio` | specs passed | all, with the phase 2 gate |
| size | `npm run size` | largest initial JS, KB gzip | under 200; models under 5 MB; textures at most 2048 px; every asset licensed |
| lhci | `npm run lhci` | worst page's median LCP and performance score | LCP under 2.5 s, CLS under 0.1, performance at least 0.9, accessibility 1, best practices and SEO at least 0.95 |
| licenses | `npm run licenses` | production packages checked | every licence on the allowlist or an exception NOTICE explains; no GSAP, GPL or AGPL |
| audit | `npm audit --omit=dev` | vulnerabilities | 0 |
| e2e:supabase | `npm run e2e:supabase` | specs passed | all (only when the stack is up) |
| conformance | `npm run conformance -- --adapter=supabase` | tests passed | all (only when the stack is up) |

The stack is up when `supabase status` works in `backends/supabase`. Start it with `npm run start -w backends/supabase`. A Supabase row says `skipped` when it is not up: say so in your report, never call that green.

## Read the table

- The run stops at the first `FAIL`. Later gates say `not run`: they are unknown, not green.
- For a `FAIL`, open its log, find the first real error (not the last line), fix the cause, and rerun. `--only` does not exist on purpose: a fix can turn an earlier gate red, so rerun the whole list. To retry one gate while you work, run its command from the table.
- Fix the code, not the gate. Never raise a budget, skip a spec, add a lint disable or loosen an assertion to get green. If a limit is wrong, change it in its own commit with the reason, in docs/PLAN.md.
- Do not tag, push to `main` or merge. The user does that.

## Report

Print the table as the script gives it, then one line per red or skipped row: what failed, where the log is, what you changed or what the user must decide.

## Adding a gate

Add it to `GATES` in `e2e/release-check.ts` with its command, a `number` reader for its output and a one-line fix, add a case to `e2e/release-check.test.ts`, and add a row to the table above. Add the same command to a CI job, so CI and this skill never differ.

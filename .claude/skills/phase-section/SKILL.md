---
name: phase-section
description: Run one section of a phase work-step doc (a lettered group in docs/phase-N.md, or a whole docs/v2/phase-N.md) from start to pull request - branch, implement every step with its check, commit per step, then push and open one PR. Use when asked to "do section X", "do step N" or continue a phase in this repo.
---

# Run a phase section

A section is one lettered group of steps in `docs/phase-N.md`. In `docs/v2/phase-N.md` (phases 6 to 12) the whole phase is one section: its file names the branch, and "How to run a step" and "Decisions" are in `docs/v2/PLAN.md`. One section is one branch, one commit per step, one pull request. The user reviews and merges.

## Before the first step

1. Read `CLAUDE.md` (git workflow and rules), the phase doc's "How to run a step", the section's table, "Decisions" and every note under "Notes". For a screen step also read `docs/design/README.md` and look at the screenshots. Read `docs/PLAN.md` when a phase starts.
2. If the user named a step, find its section and do the whole section, not only that step.
3. Check the previous section's pull request with `gh pr view <number>`. If it is still open, say so, do nothing else and wait. Do not branch from an unmerged section.
4. `git switch main`, `git pull --ff-only`, then `git switch -c feat/phase-<n>-<section-name>` (kebab-case, for example `feat/phase-2-studio-shell`).

## For each step, in order

1. Pick the skills in the step's Skill column. The lookup table in `docs/web-dev-standards.md` (section 5) fills gaps. When this repo and a skill disagree, `CLAUDE.md` and `docs/PLAN.md` win.
2. The doc marks some steps for plan mode. If the user asked for plan mode, use it. Otherwise state a short plan (files, design, risks) before coding, and say in the final report that plan mode was not used.
3. Build the smallest change that meets the step. Reuse what exists (read the notes). Write the test with the logic. Pin new dependencies to exact versions with `npm install -w <workspace> --save-exact <pkg>`, and record library versions in the doc's Decisions.
4. Prove the step's Check for real, not only with unit tests. For UI, dev-server or browser behaviour, start the app (`npm run dev -w apps/<app>`), drive it with Playwright from the scratchpad directory, and look at the screenshots. Stop the dev server afterwards (`pkill -f "react-router dev"`). Never commit screenshots or scratch scripts.
5. Run `npm run check` and `npm run format:check`. Both must be green before the commit. Fix lint at the cause, not with disable comments.
6. Tick the step's box in the phase doc and add one line under "Notes" for later steps: names, exports, gotchas, shortcuts taken. Run `npx prettier --write` on the phase doc.
7. Commit the step with its doc change: `feat(<scope>): <summary> (phase N, step M)` as a Conventional Commit. Add the attribution trailer the session requires.

If a step cannot meet its check, stop and report. Do not commit it as done and do not tick it.

## After the last step

1. Run `npm run check`, `npm run format:check` and `npm run build`. If one fails, do not push: fix it, or report it.
2. `git fetch`. If `origin/main` moved, rebase onto it, rerun the checks, and push only with `--force-with-lease`, only to this branch.
3. If `graphify-out/` exists and the code structure changed (files, exports or dependencies added, removed or moved), run `graphify update .`.
4. `git push -u origin <branch>`, then `gh pr create --base main` with `.github/pull_request_template.md` filled in: title `feat: <summary> (phase N, steps a-b)`, a short What and Why, How to test commands, and what the screenshots covered. Tick only the checklist items you verified. Leave the "Generated with Claude Code" line out of the body (maintainer preference).
5. Report: the PR link, what each step added, how it was verified, and anything skipped or different from the plan. Say that the next section waits for the merge.

## Never

- Approve, merge or enable auto-merge a pull request, or push to `main`.
- Push before every step in the section is done and committed.
- Add commits to a branch whose pull request is merged or closed. While its PR is open, review fixes go on the same branch.
- Commit `.data/`, `graphify-out/`, secrets or build output.

## Gotchas seen so far

- macOS `sed` needs `sed -i ''`. Prefer a small Python edit for multi-line changes.
- `vite.config.ts` is loaded natively by Node: it cannot import workspace packages whose files use extensionless imports. Load them with `server.ssrLoadModule` inside a plugin.
- The first load of a Vite dev server can return a 504 "Outdated Optimize Dep" once. Reload before judging a page.
- `@typescript-eslint/unbound-method` fails on interface methods used as values: declare store actions as properties (`undo: () => void`). `no-misused-promises` fails when an async handler is passed where a void callback is expected: wrap it in `void`.
- Testing Library does not clean up by itself here: call `afterEach(cleanup)`. Test files that need a DOM start with `// @vitest-environment jsdom`.

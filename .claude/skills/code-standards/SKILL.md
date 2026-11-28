---
name: code-standards
description: Team coding standards and development process - TypeScript strictness, linting/formatting, naming, function design, dependency hygiene, pull request size, code review checklist and definition of done. Use when setting up tooling for a new repo, writing or reviewing any code, or deciding whether a change is ready to merge.
---

# Code Standards & Process

Goal: code that is boring to read, safe to change, and consistent no matter who (or which AI agent) wrote it.

## Core rules

1. **TypeScript strict mode, always.** No `any` (use `unknown` and narrow). No `@ts-ignore` without a comment explaining why; prefer `@ts-expect-error`.
2. **Automate style.** Prettier formats, ESLint catches bugs. Nobody argues about style in reviews.
3. **Small functions, one job.** If you need "and" to describe it, split it. Aim for under ~40 lines.
4. **Early returns** over nested `if`s. Guard clauses first, happy path last.
5. **Pure where possible.** Keep side effects (I/O, DB, DOM) at the edges; keep business logic in pure functions that are easy to test.
6. **Name for intent.** `getActiveUsers()` not `getData()`. Avoid abbreviations except universal ones (`id`, `url`).
7. **No magic values.** Extract to named constants or config.
8. **Comments explain *why*, not *what*.** If the code needs a "what" comment, rename or refactor.
9. **Rule of three for abstraction.** Duplicate once, abstract on the third use. Wrong abstractions cost more than duplication.
10. **Small PRs.** Target under ~400 changed lines. One concern per PR (see `git-workflow`).
11. **Every bug fix ships with a regression test** (see `testing`).
12. **AI-generated code is reviewed like any other code.** You own what you commit.

## Baseline tsconfig

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,   // arr[i] is T | undefined
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "isolatedModules": true,
    "skipLibCheck": true
  }
}
```

## Tooling setup (once per repo)

```bash
npm i -D eslint prettier typescript-eslint eslint-config-prettier \
  eslint-plugin-react-hooks eslint-plugin-jsx-a11y \
  husky lint-staged @commitlint/cli @commitlint/config-conventional
npx husky init
```

```jsonc
// package.json
{
  "scripts": {
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "format": "prettier --write .",
    "test": "vitest run",
    "check": "npm run lint && npm run typecheck && npm run test"
  },
  "lint-staged": {
    "*.{ts,tsx,js,jsx}": ["eslint --fix", "prettier --write"],
    "*.{json,md,css,yml}": ["prettier --write"]
  }
}
```

```bash
# .husky/pre-commit
npx lint-staged
# .husky/commit-msg
npx --no -- commitlint --edit "$1"
```

```js
// commitlint.config.js
export default { extends: ["@commitlint/config-conventional"] };
```

Key ESLint rules to enable: `react-hooks/rules-of-hooks` (error), `react-hooks/exhaustive-deps` (warn), `@typescript-eslint/no-explicit-any`, `@typescript-eslint/no-floating-promises` (needs type-aware linting), `no-console` (warn, allow `warn`/`error`), `eqeqeq`.

## Function design examples

```ts
// Bad: nested, unclear, magic number
function process(u: any) {
  if (u) {
    if (u.age > 17) {
      if (u.status === 1) return true;
    }
  }
  return false;
}

// Good: typed, guard clauses, named constants
const ADULT_AGE = 18;
function canAccessServices(user: User | null): boolean {
  if (!user) return false;
  if (user.age < ADULT_AGE) return false;
  return user.status === UserStatus.Active;
}
```

Prefer an options object once a function has more than 2-3 parameters:

```ts
createUser({ email, name, role: "staff", sendWelcomeEmail: true });
```

Use discriminated unions instead of boolean soup:

```ts
type RequestState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: Error };
```

## Dependency hygiene

- Commit the lockfile. CI installs with `npm ci`.
- Before adding a package, check: maintained recently? weekly downloads? bundle size (bundlephobia)? Could 10 lines of our own code do it?
- Enable Dependabot or Renovate (see `ci-cd-deployment`). Run `npm audit --omit=dev` in CI.
- Pin the Node version (`.nvmrc` and `"engines"` in package.json).

## Code review checklist (reviewer)

- [ ] Does it do what the issue asked, and nothing unrelated?
- [ ] Is it readable without the author explaining it?
- [ ] Inputs validated at the boundary? Authorization checked? (see `backend-security`)
- [ ] Errors handled, loading/empty/error states present in UI?
- [ ] Tests cover the new behaviour and edge cases?
- [ ] No secrets, debug logs, commented-out code or stray TODOs without an issue number?
- [ ] Naming clear, no needless abstraction, no duplicated logic that already exists in shared code?
- [ ] Leave at least: one praise, one question or suggestion. Be kind and specific.

## Definition of Done

- [ ] `npm run check` passes locally and in CI
- [ ] Reviewed and approved by at least one teammate
- [ ] Tests added/updated; bug fixes include a regression test
- [ ] Docs/README/env example updated if behaviour or config changed
- [ ] Accessible (keyboard + screen-reader basics) for UI changes
- [ ] Preview deployment checked for UI changes

## Related skills
`project-structure`, `git-workflow`, `testing`, `ci-cd-deployment`

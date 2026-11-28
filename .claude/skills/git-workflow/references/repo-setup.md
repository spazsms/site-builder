# Repository Setup Files

Copy these into every new repository. They turn the conventions in `SKILL.md` into automatic checks.

## .gitignore (Node/React baseline)

```gitignore
node_modules/
dist/
build/
.next/
coverage/
.vercel/
.env
.env.*
!.env.example
*.log
.DS_Store
.idea/
.vscode/*
!.vscode/extensions.json
```

## Commit message check (husky + commitlint)

```bash
npm i -D husky @commitlint/cli @commitlint/config-conventional
npx husky init
echo 'npx --no -- commitlint --edit "$1"' > .husky/commit-msg
```
```js
// commitlint.config.js
export default { extends: ["@commitlint/config-conventional"] };
```

## Branch name check (pre-push hook)

```bash
# .husky/pre-push
branch="$(git rev-parse --abbrev-ref HEAD)"
pattern='^(main|master|develop)$|^(feat|feature|fix|bugfix|hotfix|release|chore|ai|claude|codex|copilot|cursor)/[a-z0-9]+([.-][a-z0-9]+)*$'
if ! printf '%s' "$branch" | grep -Eq "$pattern"; then
  echo "Branch name '$branch' does not follow Conventional Branch (<type>/<lowercase-description>)."
  echo "Rename with: git branch -m <new-name>"
  exit 1
fi
```

## .github/pull_request_template.md

```markdown
## What
<!-- One or two sentences. Title should read like a Conventional Commit. -->

## Why
Closes #

## How to test
1.
2.

## Screenshots / preview URL
<!-- For UI changes -->

## Checklist
- [ ] Branch name follows Conventional Branch
- [ ] Commits follow Conventional Commits
- [ ] Tests added or updated
- [ ] No secrets, debug logs or commented-out code
- [ ] Docs / .env.example updated if needed
- [ ] Preview deployment checked
```

## .github/CODEOWNERS

```
# Default reviewers for everything
*                     @your-org/web-team
# Area owners
/src/features/auth/   @your-org/security-reviewers
/server/              @your-org/backend
/.github/             @your-org/maintainers
```

## .github/ISSUE_TEMPLATE/task.md

```markdown
---
name: Task
about: A unit of work that becomes one branch and one PR
labels: task
---
## Goal

## Acceptance criteria
- [ ]

## Notes
```

## Branch protection / ruleset for `main`

GitHub → Settings → Rules → Rulesets → New branch ruleset, target `main`:

- [x] Restrict deletions
- [x] Block force pushes
- [x] Require a pull request before merging
  - Required approvals: 1 (2 for sensitive repos)
  - Dismiss stale approvals when new commits are pushed
  - Require review from Code Owners
  - Require conversation resolution before merging
- [x] Require status checks to pass: `lint`, `typecheck`, `test`, `build`
  - Require branches to be up to date before merging
- Repository Settings → General → Pull Requests: allow **Squash merging** only (or squash + rebase), enable "Automatically delete head branches".

## Useful aliases

```bash
git config --global alias.st status
git config --global alias.lg "log --oneline --graph --decorate --all"
git config --global alias.unstage "restore --staged"
git config --global alias.last "log -1 HEAD --stat"
git config --global alias.recent "branch --sort=-committerdate"
```

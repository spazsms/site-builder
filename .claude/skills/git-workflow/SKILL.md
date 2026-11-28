---
name: git-workflow
description: Team Git and GitHub workflow - Conventional Commits, Conventional Branch names, issue-to-PR flow, reviews, merge strategy, conflict resolution, undoing mistakes, rebasing safely, tagging releases and hotfixes. Use when starting a repo, creating a branch, writing a commit message, opening or reviewing a pull request, resolving a conflict, recovering lost work, or shipping a release.
---

# Git Workflow

Based on the team's **Git & GitHub training deck** (`references/git-github-presentation.pdf`, 71 pages). A condensed command cheat sheet with page numbers is in `references/git-essentials.md`; repository setup files (PR template, CODEOWNERS, hooks, branch-protection settings) are in `references/repo-setup.md`.

> **The rule that governs everything:** the live site changes only through `main`, and `main` changes only through reviewed pull requests. *(Deck p. 62)*

## 1. First-time setup *(p. 7, 15)*

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
git config --global init.defaultBranch main
git config --global pull.rebase true        # pull = fetch + rebase, no noisy merge commits
git config --global core.editor "code --wait"   # or nano
```
Local (`.git/config`) settings beat global (`~/.gitconfig`).

## 2. Commits: Conventional Commits *(p. 17-21)*

```
<type>[optional scope]: <description>

[optional body: why, not how]

[optional footer(s): Refs: #123, Closes #123, BREAKING CHANGE: ...]
```

| Type | Use it when | Version bump |
|---|---|---|
| `feat` | New feature | MINOR |
| `fix` | Bug fix | PATCH |
| `feat!` / `BREAKING CHANGE:` footer | Breaks an API/contract | MAJOR |
| `docs` `chore` `ci` `build` `style` `refactor` `perf` `test` | Everything else | none |

Rules:
- Imperative, lowercase description, no trailing period: `fix(nav): close the menu after a link click`.
- **One logical change per commit.** "navbar, footer and a new section" is three commits: `feat(nav)`, `fix(footer)`, `feat(news)`.
- Use `git add -p` to stage only the hunks that belong together.
- Never: `fixed stuff`, `WIP`, `asdf`, `final_v2_REAL`, `changes`.

## 3. Branches: Conventional Branch *(p. 35-40)*

Format `<type>/<description>`; trunk branches (`main`, `develop`) take no prefix.

| Prefix | Use | Example |
|---|---|---|
| `feat/` or `feature/` | New feature | `feat/issue-101-services-section` |
| `fix/` or `bugfix/` | Bug fix | `fix/issue-102-mobile-menu` |
| `hotfix/` | Urgent production fix | `hotfix/contact-link` |
| `release/` | Preparing a release | `release/v1.0.0` |
| `chore/` | Non-code task | `chore/upgrade-node-v20.11` |
| `ai/` `claude/` `codex/` `copilot/` `cursor/` | Branch created by an AI agent | `claude/refactor-header` |

Valid characters: lowercase letters, digits, hyphens, dots. No uppercase, underscores, spaces, doubled/leading/trailing hyphens or dots. Include the ticket number when there is one.

Validation regex (used by the pre-push hook in `references/repo-setup.md`):
```
^(main|master|develop)$|^(feat|feature|fix|bugfix|hotfix|release|chore|ai|claude|codex|copilot|cursor)/[a-z0-9]+([.-][a-z0-9]+)*$
```

## 4. The daily flow: issue → merged PR *(p. 50)*

```bash
# 1 Issue: describe the work (GitHub UI or `gh issue create`). Note its number, e.g. #123.
# 2 Branch from an up-to-date main
git switch main && git pull
git switch -c feat/issue-123-services
# 3 Small, focused, conventional commits
git add -p
git commit -m "feat(services): add service cards section"
# 4 Push and open a PR (title written like a commit; body contains "Closes #123")
git push -u origin feat/issue-123-services
gh pr create --fill
# 5 Review: a teammate approves or requests changes. Nobody merges their own PR.
# 6 Merge (Squash and merge), delete the branch, then sync
git switch main && git pull
git branch -d feat/issue-123-services
```

Keep your branch current while working (*p. 47*):
```bash
git fetch                      # look: safe any time
git log HEAD..origin/main      # read what is new
git rebase origin/main         # or: git pull --rebase (only on your own, unshared branch)
```

## 5. Choosing a merge strategy *(p. 51, 58)*

| Strategy | Result on main | Use when |
|---|---|---|
| **Squash and merge** (team default) | One commit per PR | Branch has WIP/noisy commits. Write the squash message as a Conventional Commit. |
| Rebase and merge | Linear copies of each commit | Every commit on the branch is already clean and meaningful |
| Merge commit | All commits + a merge commit | You want the full branch story (e.g. merging `release/*` back) |
| Fast-forward (`--ff-only`) | Pointer just moves | `main` hasn't moved since you branched |

## 6. Resolving conflicts *(p. 41-43)*

```
<<<<<<< HEAD
<a href="#services">Services</a>      ← your side (current branch)
=======
<a href="#programs">Programs</a>      ← incoming branch
>>>>>>> feat/menu-rename
```
1. `git status` and `git diff` show the conflicted files.
2. Edit each file: keep the correct result (often a combination of both), delete all marker lines.
3. `git add <file>` for each resolved file.
4. `git commit` (merge) or `git rebase --continue` (rebase). Bail out with `git merge --abort` / `git rebase --abort`.
5. **Run the build and tests before pushing.** A conflict-free merge can still be broken.

## 7. Undoing things: the undo ladder *(p. 27-32)*

| Situation | Command | Safe? |
|---|---|---|
| Unstage a file | `git restore --staged <file>` | Safe |
| Throw away edits to a file | `git restore <file>` | **Permanent** |
| Fix last commit message (unpushed) | `git commit --amend -m "..."` | Local only |
| Add forgotten file to last commit | `git add <file> && git commit --amend --no-edit` | Local only |
| Undo last commit, keep the work | `git reset HEAD^` | Local only |
| Undo a commit already pushed/shared | `git revert <commit>` | Safe on shared history |
| Park work to switch tasks | `git stash` / `git stash pop` | Safe |
| Stop tracking a file but keep it (e.g. `node_modules`) | `git rm -r --cached <path>` + add to `.gitignore` | Safe |
| Get one file back from an old commit | `git restore --source <commit> <file>` then commit | Safe |
| Recover a "lost" commit after reset/rebase | `git reflog` → `git reset --hard <id>` | Rescue |

`git reset --hard` and `git clean` delete work. Never `reset` a branch others pull from; use `revert`.

## 8. Rewriting history safely *(p. 56-60)*

**Golden rule: never rewrite history other people already have.**

- Local, unpushed commits: amend, reset, rebase freely.
- Your own pushed feature branch, after a rebase: `git push --force-with-lease` (never plain `--force`).
- Shared branches (`main`, `develop`, `release/*`): never rewrite. Use `git revert`.

```bash
git rebase main                     # replay your branch on top of main
git rebase -i HEAD~5                # squash/fixup/reword the last 5 commits
git reset --soft HEAD~5 && git commit -m "feat: add services"   # squash without an editor
git cherry-pick <commit>            # copy one commit (e.g. hotfix onto a release branch)
```

## 9. Releases and hotfixes *(p. 61-64)*

Semantic versioning driven by commit types: `fix` → v1.0.**1**, `feat` → v1.**1**.0, `feat!` → **v2**.0.0.

```bash
# Release
git switch main && git pull
git tag -a v1.0.0 -m "v1.0.0"
git push origin v1.0.0              # or: git push --tags

# Hotfix: production is broken
git switch main && git pull
git switch -c hotfix/contact-link
git commit -am "fix(contact): repair the broken form link"
git push -u origin hotfix/contact-link
# PR → reviewer checks the preview deployment → merge → main auto-deploys
git switch main && git pull
git tag -a v1.0.1 -m "v1.0.1" && git push origin v1.0.1
```

Deployment model (Vercel or similar): every PR gets a preview URL; merging to `main` deploys production.

## 10. Protect main *(p. 52)*

In GitHub → Settings → Rules/Branches for `main`:
- Require a pull request before merging (no direct pushes, not even the maintainer)
- Require at least 1 approval; dismiss stale approvals on new commits
- Require status checks to pass (lint, typecheck, test, build; see `ci-cd-deployment`)
- Require conversation resolution; block force pushes and deletion
- Add `CODEOWNERS` and a PR template (`references/repo-setup.md`)

## 11. Roles *(p. 3)*

- **Maintainer**: owns the repo settings and merges.
- **Reviewer**: reads every PR.
- **Release Manager**: tags and ships.
Rotate roles. Nobody merges their own pull request.

## 12. Working with AI coding agents *(p. 8)*

"The AI writes the code. You own the Git history."
- Agents work on their own prefixed branch (`claude/...`, `codex/...`).
- Review every diff before committing; commit in small conventional steps.
- Agent-authored PRs go through the same review and checks as human ones.

## PR checklist (author and reviewer) *(p. 53)*

- [ ] Branch name valid (Conventional Branch)
- [ ] Commits conventional; one concern per commit
- [ ] PR title reads like a commit; body links the issue (`Closes #123`)
- [ ] Branch is up to date with `main`; no conflicts
- [ ] CI green; preview deployment checked
- [ ] Reviewer leaves praise, a question and a suggestion; approve or request changes with a reason

## Related skills
`code-standards`, `ci-cd-deployment`, `testing`

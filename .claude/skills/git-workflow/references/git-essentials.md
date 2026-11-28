# Git Essentials: Cheat Sheet

Condensed from `git-github-presentation.pdf` (Git & GitHub 3-day training). Page numbers point to the deck for diagrams and full explanations. Upstream sources cited in the deck: git-scm.com/cheat-sheet, git-scm.com/docs/gittutorial, conventionalcommits.org v1.0.0, conventionalbranch.org v1.1.0.

## Deck map

| Pages | Module | Topic |
|---|---|---|
| 1-8 | Kickoff | Mission, team roles, agenda, pre-flight setup, stack (React + Vite + shadcn/ui or MUI + Vercel) |
| 9-10 | M1 | Why version control: Git compared with manual server change control |
| 11-16 | M2 | First repo: three areas, init/add/commit, housekeeping, config, Lab 1 |
| 17-21 | M3 | Conventional Commits, version bumps, Commit Message Clinic |
| 22-26 | M4 | Reading history: log, show, diff, blame, commit references, ranges |
| 27-33 | M5 | Undo ladder, restoring files, discard vs unstage, reset --hard danger zone, reflog |
| 34-40 | M6 | Branching, housekeeping, Conventional Branch naming |
| 41-43 | M7 | Merge conflicts: markers and resolution |
| 44-48 | M8 | Remotes: clone, push, fetch vs pull, force-with-lease |
| 49-54 | M9 | GitHub flow: issue → PR → review → merge, merge strategies, branch protection |
| 55-60 | M10 | Rebase, squash, cherry-pick, combining diverged branches, golden rule |
| 61-64 | M12 | Deploying with Vercel, tags and releases, hotfix drill |
| 65 | M13 | GUI tools (GitHub Desktop, GitKraken, Sourcetree, Tower, Fork, Sublime Merge, LazyGit) |
| 66-69 | Capstone | Launch day run of show, rules, grading rubric, awards |
| 70-71 | Wrap-up | Next: GitHub Actions; reference links |

## Three places your work lives (p. 12)

`working directory` --git add--> `staging area (index)` --git commit--> `repository (.git)`
`git status` tells you which area each change is in.

## Basics (p. 13-15)

```bash
git init                         # make this folder a repository
git add .                        # stage everything
git add -p                       # stage chosen parts of files
git commit -m "chore: initial commit"
git commit -am "..."             # commit modified tracked files (never new files)
git status
git mv <old> <new>               # rename and stage (history follows the file)
git rm <file>                    # delete and stage
git rm --cached <file>           # stop tracking, keep on disk
git config alias.st status       # shortcut: git st
```

## Reading history (p. 23-25)

```bash
git log --oneline --graph        # what happened, at a glance
git show <commit>                # what did this commit change
git diff                         # unstaged changes
git diff --staged                # what is about to be committed
git diff HEAD                    # staged + unstaged
git diff <a> <b>                 # compare two commits
git diff <commit> --stat         # summary
git log --follow <file>          # file history across renames
git log -G "services"            # commits that added/removed this text
git blame <file>                 # who last changed each line
git log v2.5..                   # since a tag
git log --since="2 weeks ago"
git log main..feat/services      # on my branch, not yet on main
```
Refer to commits by branch (`main`), tag (`v0.1`), ID (`3e887ab`), remote branch (`origin/main`), `HEAD`, `HEAD~3`.

## Undo (p. 28-31)

```bash
git restore --staged <file>                 # unstage (safe)
git restore <file>                          # discard edits (permanent)
git restore --staged --worktree <file>      # discard staged + unstaged (permanent)
git commit --amend -m "<message>"           # fix last message
git commit --amend --no-edit                # add forgotten staged file
git reset HEAD^                             # undo last commit, keep work
git revert <commit>                         # undo a shared commit with a new commit
git stash / git stash pop                   # park work
git clean -n  then  git clean -f            # preview, then delete untracked files
git restore --source <commit> <file>        # bring back one old file version
git reflog                                  # find lost commits
git reset --hard <commit>                   # move branch back (destroys uncommitted work)
```

## Branching (p. 36-37)

```bash
git switch -c feat/add-login-page     # create + switch
git branch                            # list
git branch --sort=-committerdate      # most recent first
git switch main && git merge feat/add-login-page
git branch -d <name>                  # delete merged branch
git branch -D <name>                  # force delete (only when you mean it)
```

## Remotes (p. 45-47)

```bash
git clone <url>
git remote add origin <url>
git push -u origin <branch>           # first push, sets tracking
git push
git fetch origin                      # download, touch nothing
git log HEAD..origin/main             # review incoming commits
git pull --rebase                     # fetch + replay your commits on top
git push --force-with-lease           # safe force push after rebasing your own branch
git push --tags
```
"Fetch is look. Pull is look and change."

## Rewriting (p. 57-60)

```bash
git rebase main
git rebase -i HEAD~5                  # pick → fixup / squash / reword
git reset --soft HEAD~5 && git commit -m "feat: add services"
git cherry-pick <commit>
git merge --squash <branch> && git commit
git merge --ff-only <branch>
git merge --no-ff <branch>
```

## Releases (p. 63-64)

```bash
git switch -c release/v1.0.0
git tag v1.0.0
git push --tags
```
`fix:` → PATCH, `feat:` → MINOR, `feat!:` → MAJOR.

## Capstone grading rubric (p. 68): a good definition of "clean history"

| Check | Points |
|---|---|
| Branch names follow Conventional Branch | 10 |
| Commits follow Conventional Commits | 20 |
| Every merge went through a reviewed PR, none straight to main | 20 |
| Conflicts resolved cleanly | 10 |
| Release tag exists | 10 |
| Hotfix delivered the right way | 10 |
| Live deployment works | 20 |

# Phase 12: Templates and release

The template library, the accessibility pass and the release.

- **Before you start:** read [PLAN.md](PLAN.md) (how to run a step, constraints, decisions), [interfaces.md](interfaces.md) and the notes in [phase-11.md](phase-11.md). The pull request of the phase before must be merged.
- **Branch:** `feat/phase-12-templates-and-release`, one pull request.
- **Done when:** the v2 exit gate in [PLAN.md](PLAN.md).

## Steps

| Done | Step | Build                                                                                                                                                                                                                                                                                                                                                                                                                     | Check                                                                                                                                                                                   | Skill                           |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| [ ]  | 22   | The template library with its six templates (Turntable, Taken apart, Sideways, Card stack, Tiles, Split) as frames in `packages/canvas/src/templates.ts`, with the filters and hover pictures. Applying one to a page that has shapes replaces them in one undo step. One full canvas site, `templates/canvas.json`, joins the starter templates and so every gate. Its models are built in code under CC0, as in Phase 5 | Every template is valid, keeps its items inside its shapes and passes axe. `npm run size` and `npm run lhci` pass for `templates/canvas.json`. The screenshot matches the Library board | scroll-3d-orbit-site, testing   |
| [ ]  | 23   | Accessibility and small screens. axe over every panel, dialog and toolbar in light and dark. Below 900 px: the side panels are hidden, the toolbar scrolls and the prompt sits at the bottom, as in the design. Selecting and panning work by touch                                                                                                                                                                       | A keyboard-only e2e builds the page in the v2 exit gate. No serious axe violation in any state. A short VoiceOver pass by the owner is written in Notes                                 | accessibility                   |
| [ ]  | 24   | Release. `gate.spec.ts` gains the journey in the v2 exit gate on json-file and on Supabase. `apps/docs` describes canvas pages, modals and where a real service for the prompt box connects. Update the README, `CHANGELOG.md` and the version, then run `release-check`                                                                                                                                                  | `release-check` is green on all templates. The page built in the gate is compared by eye with its export at 1440, 744 and 390 px. The owner merges and tags                             | release-check, ci-cd-deployment |

## Notes

Nothing yet.

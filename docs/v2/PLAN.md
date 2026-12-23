# Studio v2 plan

Studio v2: a free-form canvas editor. The person draws shapes on a page, fills them with text, media and 3D, or asks Claude to fill them, and connects buttons to pages and modals. This folder holds all planning for v2. The plan for v1 is [docs/PLAN.md](../PLAN.md); where the two differ on canvas pages, this one wins.

**Design:** the Claude Design canvas "Studio site builder", <https://claude.ai/artifact/1ucUKDYQcfq17rSqdrgMgc>. Step 1 exports it to `docs/design/studio-v2/`, because the link only opens for its owner. All of its behaviour is in one file, `Main.dc.html`; the other 11 boards open it in a different state. Claude, file storage and publishing are scripted in the prototype, so they show the intended look, not a working design.

**Architecture:** canvas pages are a second kind of page next to the section pages of v1. The document gains shapes and modals (schema version 3), and a new package, `packages/canvas`, draws them. The studio and the public site use the same component, so what is drawn is what is published. The studio adds an editing layer on top of it. The prompt box for Claude gets scripted answers through one SDK method, so a real service can be connected later.

**Exit gate:** on the local Supabase backend, starting from an empty page, a person builds a page with a headline, an image, a spinning 3D product and a sign-up form in a modal that a button opens. They publish and export it, and the export passes every gate in the v1 plan's "Quality bar". The three v1 templates still edit, export and look as they did. No step of v2 calls an AI service.

## Phases

Phase numbers continue from v1, and step numbers run from 1 to 24 across all phases. 16b was added later, and 20 moved out of v2. Do them in order.

| Phase             | Name                         | Steps     | Done when                                                                                                                   | Status               |
| ----------------- | ---------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| [6](phase-6.md)   | Foundations                  | 1 to 3    | Version 3 documents load, save and export on every backend, and all v1 templates work as before.                            | Done                 |
| [7](phase-7.md)   | Drawing canvas pages         | 4 to 7    | The fixture, with every static item, a floating shape and a modal, passes the site gates at five widths.                    | Done                 |
| [8](phase-8.md)   | The canvas editor            | 8 to 11   | A person builds a page of shapes, text and images by mouse and by keyboard alone, with undo and autosave.                   | Done                 |
| [9](phase-9.md)   | Pages, modals and publishing | 12 to 15  | A page with a sign-up form in a modal is built, previewed, published and rolled back on Supabase.                           | Done                 |
| [10](phase-10.md) | 3D and scrolling items       | 16 to 18  | All of these work on the site, in modals and in floating shapes, and have a still or plain version without WebGL or motion. | Done                 |
| [11](phase-11.md) | The prompt box, without AI   | 19 and 21 | The prompt box works with scripted answers, and is hidden on Supabase.                                                      | Done                 |
| [12](phase-12.md) | Templates and release        | 22 to 24  | The exit gate above.                                                                                                        | Done; VoiceOver open |

Shared names, types and the rules for narrow screens are in [interfaces.md](interfaces.md).

## What the review found

v2 is not a restyle of v1. These points shaped the steps:

1. **It reverses a v1 decision.** The v1 plan chose section-based editing and lists "Scope creep toward a free-form canvas editor" as a risk. Step 1 changes that plan, which the owner has agreed to (Decisions, 1).
2. **Two features have no backend.** Nothing calls Claude today, and there is no hosting, so `<name>.studio.example` addresses cannot work. Phase 11 builds the front end of the first, with scripted answers. The second comes after v2 (Decisions, 4).
3. **The shared 3D canvas does not fit.** v1 draws every scene on one fixed canvas above the page. Shapes overlap, float, clip and open in modals, so an object would cover the text placed over it and disappear behind a modal. Phase 10 gives each object its own canvas, with a limit on how many run at once.
4. **The published document would contain drafts.** Shapes beside the page are drafts, but the site puts the whole document in the page's data. Step 3 removes them before the build.
5. **The design does not cover** the sign-in and role states, the save conflict dialog, the search description, text alternatives for images, or a way to draw, move and resize shapes by keyboard. v1 has the first three; the steps add the rest.

## Decisions

The owner answered all five on 2026-12-19.

1. **Canvas editing joins the product: yes**, next to sections. This reverses the decision in the v1 plan. The cost is that a layout can now look poor on a phone, which is why the narrow layout is automatic and tested.
2. **v1 pages stay as they are: yes.** Section pages keep the v1 editor, new pages are canvas pages, and nothing is converted. Sections such as pricing, FAQ and the orbit, journey and reveal scenes remain available only on section pages. Placing sections on the canvas would come after v2.
3. **Claude is not connected in v2.** The owner chose this because the API is paid per use. Phase 11 builds the prompt box with scripted answers and one connection point, `fillShape`. The box shows with the memory and json-file adapters, and is hidden on Supabase, so nobody takes a scripted answer for a real one (confirmed by the owner on 2026-12-19). When Claude is connected, the choice is `claude-opus-5-5` at medium effort.
4. **Public address: not in v2.** Publish saves a version in the database, and someone runs `npm run export` and uploads the result to a host, as in v1. Putting the site online from the Publish button comes after v2 is finished (see "After v2").
5. **3D files: the list in the design**, `.glb`, `.gltf`, `.obj` and `.usdz`. The studio converts the last three to GLB in the browser before the upload (step 16b), so storage, the pipeline and the site still handle GLB only.

Settled in this plan:

- Modals are a separate list in the document, not pages. Every v1 loop over `pages` expects a path, so those stay correct.
- The studio draws the page directly with `FrameView` rather than in the iframe, so dragging needs no messages between windows. Preview keeps the iframe, because it shows the real site.
- Drafts stay in the saved and published document, so that a rollback restores them. `liveSite` removes them when the site is built. The published document can be read through the API, so step 24's docs say that a draft is hidden from the site but is not secret.

## After v2

Not planned in steps yet. Nothing in v2 has to be redone for any of them.

1. **Publish puts one site online.** Publish also starts a build on one static host that the owner sets up once. It needs a host account, a build job with access to the published document, and a live status in the Publish panel. Check the host's current prices and limits first, and whether its free plan is enough.
2. **An address per site**, `<name>.<our domain>`, as in the design. It also needs a domain with wildcard DNS and certificates, unique names, taking sites down and handling abuse. It belongs with workspaces and billing in the v1 plan's "Later · SaaS".
3. **Connect Claude to the prompt box.** The work is written down in [phase-11.md](phase-11.md), under "Later: connect Claude".

## How to run a step

1. Start a fresh session (`/clear`) and say: "Read docs/v2/PLAN.md, docs/v2/interfaces.md and docs/v2/phase-N.md, and do step M."
2. Do that step only. Use plan mode first for steps 2, 4, 8, 9, 16, 16b and 23.
3. Write the named tests first and see them fail. The step is done when its check passes and `npm run check` is green.
4. Tick the box and add one line under "Notes" in the phase file if a later step needs to know something.
5. After a successful step, run `/graphify . --update` if the code structure changed. Skip it for docs, copy, styling and small fixes.
6. Each phase is one local branch, named in its file, and one pull request (see "Git workflow for phase work" in [CLAUDE.md](../../CLAUDE.md)). You review and merge it.

## Constraints

Every step includes these, along with the rules in [CLAUDE.md](../../CLAUDE.md).

- The grid is 24 px. A drag under 72 px places the default size: 360×216, or 240×240 for a sphere. A shape is never smaller than 96 px. Zoom runs from 25% to 200% in steps of 10%.
- The default page is 960 px wide. The default modal is 480×360 and resizes between 288×192 and 912×1200.
- The exported site's CSP stays as it is, apart from `media-src` (step 7) and `frame-src` (only if step 7 needs it). It blocks `<style>` elements, so positions reach the page as custom properties in `style` attributes, and all rules live in a static stylesheet.
- Initial JavaScript stays under 200 KB gzip. Three.js, the 3D file converters, the PDF viewer and the canvas editor load lazily.
- Every item works with reduced motion, without WebGL and by keyboard.
- Copy comes from the design, word for word, unless this plan says otherwise. Build the UI with shadcn/ui in `packages/ui`.
- No AI service is called, no AI package is installed and no key is needed. When Claude is connected later, its key exists only as an edge function secret, never in a `VITE_` variable, the document or a log.

## Review focus

Cases the design implies but does not show. Each has a test in the step named.

1. Two people edit the same site: the save conflict dialog of v1 still appears, and no drag in progress is lost without notice (step 9).
2. A shape, page or modal that a button points to is deleted: the button becomes "No modal connected yet", and the publish list names it (step 12).
3. The page is zoomed to 200%, or text is twice as long as designed: text is not cut off and no shape overlaps the next on a phone (step 4).
4. A draft shape holds private text: the text is nowhere in the exported files (step 3).
5. An answer is slow, fails, or arrives while the person has moved or deleted the shape: the shape is never half filled, and the prompt text is kept (step 21).

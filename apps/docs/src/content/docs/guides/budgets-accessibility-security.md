---
title: Budgets, accessibility and security
description: The limits every site and every change must meet, and how each one is checked.
---

Every starter template meets these limits, and a change that breaks one does not merge. `npm run release-check` runs all of them in order and prints one table.

## Performance budgets

| Limit                                                                       | Checked by                         |
| --------------------------------------------------------------------------- | ---------------------------------- |
| Initial JavaScript under 200 KB gzip                                        | `npm run size`                     |
| Each model under 5 MB                                                       | `npm run size`                     |
| Textures at most 2048 px                                                    | `npm run size`                     |
| Every asset has a `license`                                                 | `npm run size`                     |
| Largest Contentful Paint under 2.5 s, mobile profile                        | `npm run lhci`, `e2e/perf.spec.ts` |
| Cumulative Layout Shift under 0.1                                           | `npm run lhci`                     |
| Lighthouse: performance 0.9, accessibility 1, best practices 0.95, SEO 0.95 | `npm run lhci`                     |

How a site stays inside them:

- **three.js loads late.** A scene's code and model load once its section is within one screen of the visitor, not at page load. A page whose scene is near the top loads all of it at once and fails the budgets. Put enough content above a scene, or the scene will cost the first paint.
- **Copy is in the HTML.** Pages are prerendered, so the text is there before any script runs.
- **Fonts are self-hosted** (Inter and Manrope), with a fallback face sized to match, so the page does not jump when the font arrives.
- **Models are optimised.** The asset pipeline compresses uploads. The Media dialog flags a model over 5 MB.
- **The frame rate adapts.** The 3D canvas lowers its pixel ratio when frames take too long and never raises it again.

`npm run size` exports each starter template and checks the files. `npm run lhci` exports each one and runs Lighthouse 5 times per page, using the median.

## Accessibility

The target is WCAG 2.2 AA. Each scene block has two fallbacks, and both carry the full content:

- **Reduced motion.** The visitor's setting gives a still view or a cut between viewpoints, never a fly-through.
- **No WebGL.** The poster image shows, and every viewpoint's text is in the page as ordinary headings and paragraphs.

What is checked on every starter template, on desktop and on a phone, in default, reduced-motion and no-WebGL modes:

- axe-core finds no serious or critical violation, and no failure of the rules `color-contrast`, `heading-order`, `page-has-heading-one` or `region` (`e2e/a11y.spec.ts`).
- Keyboard use works: Tab reaches the skip link first, every stop has a visible focus ring, the order follows the page, PageDown steps through every viewpoint, and the contact form fills and sends by keyboard (`e2e/keyboard.spec.ts`).
- The studio's dialogs, the editor and the sign-in page pass axe and work by keyboard, and closing a dialog returns focus to the button that opened it (`e2e/studio-a11y.spec.ts`).

When you write a block, use semantic elements, give every control a name, keep headings in order, and do not hide content behind a scroll animation.

## Security

- **Strict Content Security Policy.** An export ships it as `_headers`, an nginx include and a `<meta>` tag. Scripts are allowed from the site and by hash, never with `unsafe-inline`. A test fails any page that reports a violation. See [Export and deploy](/guides/export-and-deploy/).
- **Documents are validated on save.** Every `href` must be `http:`, `https:`, `mailto:`, `tel:` or a path. No text may exceed 10 000 characters. Each block's own limits apply when a page draws. No block renders raw HTML, and an ESLint rule bans the ways to write it.
- **Uploads are checked by their bytes**, not by name. SVG is rebuilt by a sanitiser, so it cannot carry a script.
- **Roles are enforced in the database** with row-level security, and a role check comes before any lookup.
- **Forms** are public, rate-limited per client and protected by a honeypot field.
- **Containers are locked down.** The asset pipeline runs read-only, as a non-root user, with no capabilities.
- **CI scans** every pull request with CodeQL, scans the whole history for secrets with gitleaks, and runs `npm audit` on production dependencies.
- **Window messages.** The studio and the preview talk over one bridge that names the exact origin on every send and checks origin, window and message shape on every receive.

Report a vulnerability as `SECURITY.md` in the repository describes. Do not open a public issue for one.

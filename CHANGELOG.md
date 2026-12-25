# Changelog

All notable changes. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows [Semantic Versioning](https://semver.org/).

## 2.1.0

### Studio

- Fixed: **Add page** in the section editor now adds a canvas page. A site with only section pages had no way to get one.
- The blank starter's Home is now an empty canvas page, so a new site opens in the canvas editor. Existing drafts stay as they are.
- Canvas editor: **Forward** and **Backward** buttons for shapes and items, side handles for width or height alone, more shape colours and a hex code field.
- Fixed: a dragged item's outline no longer stays behind; the file picker says which kind of file it takes; a disabled send button says why and can add its email field; a text's outline fits its words; the toolbars stay inside the window.
- Fixed: moving a loose item (one placed straight on the page) no longer leaves an empty copy of its shape, and deleting it removes the shape too.

### Site

- A button on a canvas page now fills the box it was drawn in, so it can be wider or taller than before.
- Fixed: a canvas page with a 3D object below the first screen no longer checks the device for WebGL while the page loads, which held up the page on slow phones.

## 2.0.0

Canvas pages, next to the section pages of 1.0.0.

### Studio

- Canvas editor: shapes on a 24 px grid, by mouse, touch or keyboard, with size templates, snapping, floating shapes and drafts beside the page.
- Items: text edited in place, buttons, images, video, GIF, PDF, 3D objects with sliders and colour swatches, email fields, sideways galleries and card stacks.
- Modals, button actions, a page theme panel, preview at three widths and publish checks.
- A library of six page templates, and a prompt box with scripted answers (no AI is connected; hidden on Supabase).
- `.gltf`, `.obj` and `.usdz` models are converted to GLB in the browser.

### Site and backend

- Canvas pages reflow on tablets and phones, and every item works by keyboard, with reduced motion and without WebGL.
- A new starter template, `canvas`.
- GIF, MP4, WebM and PDF uploads.

### Changed

- The site document is schema version 3. Version 1 and 2 documents are migrated when they are read, so a backend or tool that reads documents must accept version 3.
- `SiteDataProvider` has one new optional method, `fillShape`.
- Supabase needs the new migrations.

## 1.0.0

First release. A site is one JSON document: the studio edits it, the renderer draws it, a backend stores it.

### Studio

- Section-based editor: page list, section tree with drag and drop, live preview in an isolated frame, and a settings panel generated from each block's schema.
- 3D viewpoint capture: move the preview camera, save the pose, and scrub the scroll to check each viewpoint.
- Media library: upload models and images, with a licence on every asset and a budget badge (model under 5 MB, textures at most 2048 px).
- Undo and redo, keyboard shortcuts, autosave of the draft, and a conflict dialog when two people edit.
- Publish with a diff summary, version history and rollback.
- Sign-in, roles (owner, admin, editor, viewer), a members panel and a submissions inbox for form blocks.

### Blocks

- 3D scenes: `scene.orbit` (orbit showcase), `scene.journey` (fly-through) and `scene.reveal` (text behind the object), each with a poster and a still layout for visitors with no WebGL or reduced motion.
- Motion: `hero.parallax`, `motion.counters`, `motion.marquee` and `motion.split-text`.
- Content: `content.nav`, `content.hero`, `content.features`, `content.specs`, `content.pricing`, `content.faq`, `content.cta` and `content.footer`.
- Forms: `form.contact`, with submissions stored by the backend.

### Site and export

- Public site prerendered with the copy in the HTML before any script runs.
- Static export (`npm run export`) that any web server can host, with a strict Content Security Policy as a `_headers` file, an nginx include and a meta fallback.
- Three starter templates (`demo`, `journey` and `reveal`) and an empty `blank`, loaded with `npm run template`.

### Backend and assets

- One backend contract (`openapi.yaml`, a TypeScript SDK and a conformance suite). Supabase is the reference backend, with row-level security, storage buckets and edge functions.
- Asset pipeline that optimises uploaded models and images, as a library and as a small hardened container service.

### Quality gates

- `npm run release-check` runs every gate in order: lint, types, tests, build, site, export and studio end-to-end, size budgets, Lighthouse CI, licence audit, `npm audit`, and the Supabase gates.
- Accessibility: axe-clean on every page of every template and in the studio, keyboard and screen-reader support.
- Security: server-side authorisation checks, input limits, hostile-data tests, CodeQL and gitleaks in CI.
- Budgets: initial JavaScript under 200 KB gzip, LCP under 2.5 s, CLS under 0.1.

### Documentation

- `apps/docs`: guides and reference pages generated from the code (blocks, contract, document), with a link checker.
- `README.md`, `CONTRIBUTING.md` and `SECURITY.md`.

### Licence

- MIT. Production dependencies are checked by `npm run licenses`; the exceptions are in `NOTICE`.

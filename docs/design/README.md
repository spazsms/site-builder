# Design references

Mockups of the product's screens, exported from the design canvas so Claude Code (and anyone without access to the canvas) can build from them. **The files here are the reference.** The canvas link is for people: it needs a claude.ai sign-in, so Claude Code can't open it.

| Screen | Folder | Used in | Source canvas |
| --- | --- | --- | --- |
| Studio editor (orbit showcase selected) | `studio/` | Phase 2, `apps/studio` | [Site Builder Studio UI](https://claude.ai/artifact/SL4rhsJWjjAVn37stVzW8X) · exported 2026-11-27 |
| Studio v2, the canvas editor (12 boards) | `studio-v2/` | Phases 6 to 12, `apps/studio` | [Studio site builder](https://claude.ai/artifact/1ucUKDYQcfq17rSqdrgMgc) · exported 2026-12-19 |

Add a row when a new screen is designed.

## How to use a reference (instructions for Claude Code)

1. **Look first:** open `studio-editor.png` (desktop) and `studio-editor-mobile.png` (phone width) to see layout, hierarchy and states.
2. **Then read** `studio-editor.html` for exact colours, sizes, spacing and copy. It's a static page; open it in a browser if useful.
3. **Rebuild, don't copy.** Implement the screen with shadcn/ui components from `packages/ui` and Tailwind classes, using the mapping below. Never paste the mockup's inline styles into the app.
4. **Match it closely:** pane layout, order of controls, labels, states (selected, pressed, disabled) and the copy. Where the mockup and docs/PLAN.md disagree on behaviour, the plan wins; on look and layout, the mockup wins.
5. `studio-editor.dc.html` is the canvas's own source file (design-tool syntax with `{{holes}}` and `<sc-for>` loops). Use it only if the static HTML is unclear.
6. `preview-camera.png` is a screenshot of the drone demo used inside the preview pane. In the real app that pane is a live iframe of `apps/site`.

## Studio editor: what to build

**Layout.** A 56 px top bar, then three panes in a wrapping row:

| Pane | Width | Contents |
| --- | --- | --- |
| Left: structure | 248 px min | Pages list, sections of the current page (drag handles), selected section expanded to its viewpoints, "Add section" |
| Centre: preview | fluid (fills the rest) | Toolbar (device, reduced motion, no WebGL, Orbit mode, Add viewpoint), framed live preview with selection outline and label, scroll scrubber with one marker per viewpoint |
| Right: inspector | 320 px min | Selected section's header + Content/Scene/Style tabs, then the Scene tab's groups: Model, Scroll style, current viewpoint, Motion, Fallbacks |

Below about 1130 px the panes wrap; on a phone they stack (left, preview, inspector), as in `studio-editor-mobile.png`.

**Tokens** (shadcn "zinc" base; map onto shadcn CSS variables):

| Use | Value |
| --- | --- |
| App background / panels | `#fafafa` / `#ffffff`; preview area `#f4f4f5` |
| Borders | `#e4e4e7` (inputs `#d4d4d8`) |
| Text / secondary text | `#09090b` / `#52525b` (labels at 12 px stay ≥ 4.5:1) |
| Primary button | `#18181b` on `#fafafa` text |
| Selection and editing accent | blue `#2563eb`, tint `#eff6ff`, strong `#1d4ed8`, row `#dbeafe` |
| Success | `#dcfce7` / `#166534` (budget badge), dot `#16a34a` |
| Radius | 6 px (small controls), 8 px (buttons, inputs), 10–12 px (cards, preview frame) |
| Type | Inter; 14 px body, 13 px controls, 12 px labels, 11 px meta; 600 for headings and names |

**Component mapping**

| Mockup element | shadcn/ui |
| --- | --- |
| Publish / Add viewpoint | `Button` (default; Add viewpoint uses the blue accent variant) |
| Preview, Replace, Reduced motion, No WebGL | `Button variant="outline"` (the two toggles: `Toggle`) |
| Undo, redo, add page, prev/next viewpoint | `Button variant="ghost" size="icon"` + `Tooltip`, each with `aria-label` |
| Device switch, Card side | `ToggleGroup type="single"` |
| Scroll style (Orbit / Journey / Text-behind reveal / Exploded view) | `ToggleGroup` or `RadioGroup` styled as cards |
| Content / Scene / Style | `Tabs` |
| Heading, Text | `Label` + `Input`, `Label` + `Textarea` |
| Pause at each viewpoint, Camera smoothing | `Slider` |
| Fallback options | `Checkbox` + `Label` |
| Role, budget status, draft status | `Badge` |
| Model card, viewpoint card | `Card` |
| Section tree with expanded section | `Collapsible` rows, drag handles via dnd-kit |
| Panes | `ScrollArea`; dividers `Separator` |
| User | `Avatar` |

**Behaviour the mockup implies** (static in the mockup, real in the app):

- Selecting a section or viewpoint anywhere (tree, preview, scrubber marker, prev/next) selects it everywhere: tree highlight, preview outline and label, scrubber position, inspector.
- **Orbit mode** turns on orbit controls inside the preview iframe; **Add viewpoint** reads the camera (angle, height, distance, target) and appends a station; **Recapture from preview** overwrites the current one. Talk to the iframe over the `postMessage` bridge in `packages/editor-kit`.
- Scrubber markers scroll the preview to that viewpoint; the header text shows the position.
- Device buttons resize the iframe to 1440 / 768 / 390 px; Reduced motion and No WebGL set preview flags so the fallbacks can be checked.
- "Draft saved" reflects autosave (etag conflicts show an error state). Publish and the theme controls are hidden or disabled for roles that can't use them (role matrix in docs/PLAN.md).
- Model card shows the asset pipeline's result: original and optimised size, and a warning badge when still over the 5 MB budget.

## Studio v2: the canvas editor

Each board is one `.dc.html` file and one PNG with the same name, at 1440×900. Start from the PNG. All markup, sizes, copy and behaviour are in `Main.dc.html`; the other 11 files only open it in another state (its `start` property). The files need the design tool's runtime, so they do not run on their own. Claude, file storage and publishing are scripted in them. Where a board and [docs/v2/PLAN.md](../v2/PLAN.md) disagree on behaviour, the plan wins.

| Board | Shows |
| --- | --- |
| `Start` | Empty page, Rectangle tool with the size row |
| `Main` | A free form drawn, its toolbar and the prompt box |
| `Filled` | The shape filled, Site theme panel open |
| `Library` | Template library |
| `Publish` | Publish panel |
| `Dark` | `Main` in the dark studio |
| `Preview` | Preview with a floating shape |
| `NewPage` | "What kind of page is this?" |
| `ModalPage` | Designing a modal |
| `Connect` | Connecting a button to a modal |
| `ModalOpen` | Preview with the modal open |
| `Sizes` | Placing a size template |

**Studio colours** (the `.st` and `.st.dark` rules in `Main.dc.html`). They colour the studio only; the page keeps the site's own theme.

| Use | Name in the file | Light | Dark |
| --- | --- | --- | --- |
| Area around the page | `--ground` | `#DCE1EA` | `#151926` |
| Grid dots | `--gdot` | `rgba(16,19,28,.36)` | `rgba(214,222,245,.32)` |
| Panels | `--panel` | `#FAFBFD` | `#1E2333` |
| Text | `--fg` | `#10131C` | `#EEF1F9` |
| Secondary text | `--muted` | `#566074` | `#A4AEC6` |
| Borders | `--line` | `#C6CEDB` | `#3A4159` |
| Hover, selected row, inputs | `--soft` | `#E9EDF4` | `#2A3045` |
| Selection and main action | `--sig` | `#2A3CFF` | `#8390FF` |
| Text on it | `--sigfg` | `#FFFFFF` | `#0E1120` |
| Toolbar and Publish button | `--bar` | `#10131C` | `#EEF1F9` |
| Text on it | `--barfg` | `#FFFFFF` | `#10131C` |
| Hover on it | `--barsoft` | `#272C3B` | `#D3D9E8` |

The studio's font is Geist. On the page itself the selection outline stays `#2A3CFF` in both modes.

## Keeping references current

When a screen changes on the canvas, re-export it (ask Claude in the claude.ai chat to export the Studio design into `docs/design/`), replace the files in its folder, and update the export date in the table above. Don't edit the exported files by hand; change the canvas instead.

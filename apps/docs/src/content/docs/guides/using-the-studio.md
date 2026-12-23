---
title: Using the studio
description: Edit section pages and canvas pages, manage media, publish, roll back and read submissions.
---

The studio is a single page. The top bar holds the site name, the save badge, Undo and Redo, and the buttons Media, Members, Submissions, History and Publish. The left pane lists pages and sections. The centre is a live preview of the page. The right pane edits whatever is selected.

This describes a section page. A [canvas page](#canvas-pages) has its own editor. Roles, media, publish, history, submissions and members work the same on both.

## Roles

What you can do depends on your role. With the local file data you are the owner. With [Supabase](/guides/backends/) each person has one role.

| Role   | Can                                                                                     |
| ------ | --------------------------------------------------------------------------------------- |
| viewer | Look at drafts and the preview, and open History.                                       |
| editor | Edit copy, add, remove and reorder sections and pages, upload media.                    |
| admin  | Everything an editor can, plus theme, SEO, publish, roll back, members and submissions. |
| owner  | Everything. A site always keeps at least one owner.                                     |

The server enforces this. A button that is hidden or disabled in the studio is also refused by the backend.

## Pages and sections

A site has pages. A new page is a [canvas page](#canvas-pages). A section page, which a starter template gives you, is a list of sections. Each section is one [block](/reference/blocks/).

- **Add a page** with the plus button above the page list. Give it a name and a path such as `/specs`. It opens in the canvas editor.
- **Add a section** with **Add section** at the bottom of the section list. Pick a block. It goes after the selected section.
- **Reorder** a section by dragging its handle, or with the keyboard: focus the handle (it is named "Reorder" and the section's name), press Space, move with the arrow keys, press Space again.
- **Duplicate** or **delete** a section with the buttons beside its name.
- **Edit** a section by selecting it. The right pane shows its fields, with the labels and limits from the [block reference](/reference/blocks/). Text fields stop at the block's limit.

Undo and Redo (`Ctrl+Z`, `Ctrl+Shift+Z`, or `Cmd` on a Mac) cover every change in this session. The studio saves the draft by itself; the badge says "Draft saved". If someone else saved the draft first, the dialog "This draft changed somewhere else" lets you **Reload their version** (and lose your unsaved edits) or **Keep mine**.

Nothing here changes the public site. Only publishing does.

## Site settings

With no section selected, the right pane edits the site: its name, the theme (background, text and accent colours, heading and body fonts, corner radius, motion level) and, per page, the SEO title and description. The theme's colours drive every block.

## Canvas pages

A canvas page is free-form: you draw shapes on a 24 px grid and put items in them. Section pages stay as they are, and nothing converts one into the other.

- **Draw** with Rectangle, Sphere or Free form in the toolbar at the bottom. Drag on the page, or press Enter on the tool for a shape of the default size in the middle of the view.
- **Move and resize** by dragging, or with the arrow keys (with Shift to resize). Delete removes the selection, Escape lets go of it.
- **Add** text, a button, an image, video, GIF, PDF, 3D model or email field to the selected shape. A file can also be dropped on the page.
- **Resize** with the handles: a corner changes both sides, a side handle one. **Forward** and **Backward** on the toolbar change what is on top. A text is as tall as its words, so only its width can be set.
- **Templates** puts a ready-made set of shapes on the page, in place of what is there. One undo brings the old shapes back.
- A shape beside the page is a **draft**. It is saved, but the public site leaves it out. A draft is hidden from the site, but it is not secret: anyone who may read the published document through the API can read it.
- Below 600 px and on tablets the site stacks the shapes into one column. The screen size buttons show how.

### Buttons and modals

Select a button, image or text and open **Action** to choose what a click does: go to a page, open a modal, open a web address, scroll to a shape, or send a form. **Connect a modal** makes a new modal or picks an existing one. A modal is edited like a page. A shape with an email field is a form, and a button in the same shape with the action **Send the form** sends it. A button with no action, or a send button with no field in its shape, is disabled on the page. Publishing lists buttons that lead nowhere and modals that nothing opens.

### Ask Claude

With the local file data a box beside the selected shape fills it from a description. The answers are scripted: no AI is connected, and nothing is sent anywhere. On Supabase the box is hidden. [Backends](/guides/backends/#the-prompt-box) says where a real service connects.

## Viewpoints

Three blocks tell a story as the visitor scrolls: `scene.orbit` (a camera circles a model), `scene.journey` (a model flies a route) and `scene.reveal` (headlines with the model covering them). Each has a list of steps: viewpoints, milestones or headlines.

To place a viewpoint in an orbit or journey block:

1. Select the section and turn on **Orbit mode** above the preview.
2. Drag in the preview to turn and tilt the camera until the model sits the way you want.
3. Click **Add viewpoint** (or **Add milestone** for a journey). The camera angle is saved.
4. Fill in the card's heading and text in the right pane.

The **Scroll position** slider scrubs through the story the way a visitor scrolling would. The buttons beside the device sizes switch the preview to **Reduced motion** and **No WebGL**, so you can check the fallbacks every scene block must have.

## Media

**Media** opens the media library.

- **Upload file** takes a model (`.glb`) or an image (PNG, JPEG, WebP or SVG). The backend looks at the file's bytes, not its name, and refuses any other type.
- Models and images go through the asset pipeline when it is running. The library then shows the saving, for example "175 KB → 42 KB after optimisation".
- A model shows whether it fits the 5 MB budget. A model over it is flagged.
- Each file has a **Licence** field. Fill it in: `npm run size`, which CI runs, fails on an asset without one.
- For a model, **Upload poster image** sets the picture shown where there is no WebGL, or **Use this view as poster** captures the current preview.

## Publish

**Publish** makes the saved draft the live site. The dialog lists what changed since the last publish: pages added, sections added, changed or removed, theme and SEO changes. Add a note ("What changed, for the version history") and confirm. Only admins and owners can publish.

## History and roll back

**History** lists every publish and rollback, newest first, with its note. The live version is marked. **Roll back** on an older version publishes that version again, and also makes it the new draft. A dialog asks you to confirm.

## Submissions

Forms in a published site (the `form.contact` block) send to the backend. **Submissions** shows them, newest first, by form. Submissions hold visitors' personal data, so only admins and owners see this button. Submissions need a backend that stores them: see [Backends](/guides/backends/).

## Members

**Members** (admins and owners) lists the people on the site and changes their role. An admin cannot change an owner's role or make someone an owner.

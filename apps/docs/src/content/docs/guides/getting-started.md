---
title: Getting started
description: Clone the repo, run the studio, load a starter template and export a static site.
---

By the end of this page you have the studio and the public site running on your machine, a starter template loaded, and a static copy of the published site in a folder you can upload to any host.

## What you need

- Node 24 or newer (the repo has an `.nvmrc`; `nvm use` picks it).
- Git and npm. npm comes with Node.

You do not need a database or Docker for this page. The studio keeps its data in files. [Backends](/guides/backends/) covers Supabase.

## Clone and install

```sh
git clone <the repository url> site-builder
cd site-builder
nvm use
npm ci
```

`npm ci` installs every package in the repo (it is an npm workspace). Run `npm run check` once if you want proof that the clone is healthy: it runs the linter, the type checker and the unit tests.

## Run the studio and the site

```sh
npm run dev
```

This starts three apps:

| App    | Address                 | What it is                                              |
| ------ | ----------------------- | ------------------------------------------------------- |
| Studio | `http://localhost:3001` | Where you edit the site.                                |
| Site   | `http://localhost:3000` | The public site. The studio frames its `/preview` page. |
| Docs   | `http://localhost:4321` | This documentation.                                     |

On a clean start the studio opens the Blank starter: one empty canvas page. Your data is in `apps/studio/.data/` (ignored by git). Uploaded files go to `apps/site/public/uploads/`. In this mode there is no sign-in: you are the owner of the site.

The first time you open a page the dev server can answer once with a 504 ("Outdated Optimize Dep"). Reload the page.

## Load a starter template

A starter template is a ready-made site. There are three, and `blank` is the empty one:

| Template  | Scroll style                                     |
| --------- | ------------------------------------------------ |
| `demo`    | Orbit: the camera circles a drone as you scroll. |
| `journey` | Journey: a parcel glider flies a route.          |
| `reveal`  | Reveal: giant text with the object covering it.  |

With the dev server stopped or running, load one into the draft:

```sh
npm run template -- --adapter=json-file --site=site_blank --template=demo
```

The command uploads the template's model and images the way the studio does, then saves one draft. It prints `Loaded demo into the draft of site_blank: 20 sections, 4 assets uploaded`. A draft that already has sections is refused; add `--force` to replace it.

Reload the studio. The page list shows Home, Specs and Contact, and the section list shows the demo's sections.

## Publish

A draft is private. In the studio, click **Publish**. The dialog lists what will go live; click **Publish** again. The badge in the top bar reads "Published". The site at `http://localhost:3000` shows the published copy.

## Export a static site

The export reads the published site and writes plain files:

```sh
npm run export -- --adapter=json-file --site=site_blank --out=../site-export
```

It prints `Exported 3 pages and 5 asset files to ...`. To look at the result, serve the folder with any static server, for example:

```sh
python3 -m http.server 8080 --directory ../site-export
```

Open `http://localhost:8080`. The export has no server of its own, so it works on any static host. [Export and deploy](/guides/export-and-deploy/) lists the files, the security headers and how to point the contact form at a backend.

## Where to go next

- [Using the studio](/guides/using-the-studio/): sections, viewpoints, media, publish, history and submissions.
- [Backends](/guides/backends/): move from files to Supabase, with sign-in and roles.
- [Writing a block](/guides/writing-a-block/): add a new section type.
- [Blocks reference](/reference/blocks/): every block, its props and limits.

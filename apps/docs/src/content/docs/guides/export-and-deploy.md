---
title: Export and deploy
description: Export the published site as static files and put them on a host.
---

The public site is static. `npm run export` reads the published copy of a site and writes HTML, JavaScript and assets that any web server can serve. There is no server to run and no database to reach when a visitor loads a page.

## Export

```sh
npm run export -- --adapter=json-file|rest|supabase --site=<id> --out=<dir>
```

| Option       | Meaning                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------- |
| `--adapter`  | Where the published site is read from: `json-file` (the studio's local data), `rest` or `supabase`. |
| `--site`     | The site id. The starter site is `site_blank`.                                                      |
| `--out`      | The output folder. It must be empty, missing, or an earlier export (which is replaced).             |
| `--data`     | `json-file` only: the data folder. Default `apps/studio/.data`.                                     |
| `--base-url` | `rest`: the API base URL. `supabase`: the project URL (default: the local stack).                   |

The `supabase` adapter also needs the project's anon key in `SUPABASE_ANON_KEY` when you pass `--base-url`. The anon key is public by design. Never use the service role key here.

The export fails with "Nothing is published for site ..." until someone publishes in the studio. It reads the site as an anonymous visitor would, so a draft is never exported.

## What you get

```
index.html, specs/index.html, ...   one HTML file per page, with the copy already in it
assets/                             scripts and styles (hashed names) and the site's models and images
*.data                              route data the pages fetch when a visitor navigates
_headers                            security and cache headers (Netlify and Cloudflare Pages)
headers.nginx.conf                  the same headers as an nginx include
.site-export                        marks the folder as an export, so the next export may replace it
```

Every HTML page also carries a `Content-Security-Policy` `<meta>` tag, as a fallback for hosts that cannot set headers.

## Security headers

The policy allows scripts from the site itself and the inline scripts the page contains, matched by `sha256` hash that the export computes. It never uses `unsafe-inline` for scripts. `connect-src` allows the site's own origin and the origin of the form backend.

Where you can set headers, set them: the `<meta>` tag cannot carry `frame-ancestors`, and browsers ignore it there.

- **Netlify and Cloudflare Pages** read `_headers` from the output folder. No setup.
- **nginx**: include `headers.nginx.conf` in the `server` block.
- **Other hosts**: copy the headers from `_headers`.

The caching rules are in the same files. Pages and route data are `no-cache`, so a new publish shows at once. Everything under `/assets/` is `immutable`: its names change when its content does.

## Contact forms

A form block sends its submissions to a backend. An export from `rest` or `supabase` points its forms at the backend it read from. A `json-file` export has no backend, so a form shows "could not be sent". To point a `json-file` export at one, set these in the shell when you run the export:

| Variable            | Meaning                                                             |
| ------------------- | ------------------------------------------------------------------- |
| `VITE_FORM_ADAPTER` | `rest` or `supabase`.                                               |
| `VITE_FORM_URL`     | The backend's URL (the REST base URL, or the Supabase project URL). |
| `VITE_FORM_KEY`     | The Supabase anon key.                                              |

The `.env.example` files in `apps/site/` and `backends/supabase/` list every variable.

## A static host

Upload the folder. On Netlify or Cloudflare Pages the headers apply by themselves. On any other host, serve the folder as it is: a request for `/specs` must reach `specs/index.html`.

To try it locally:

```sh
python3 -m http.server 8080 --directory <dir>
```

## The studio is static too

`npm run build -w apps/studio` writes `apps/studio/build/client`. It is a single-page app with its own `_headers` file, built from the `VITE_*` variables in the environment (`VITE_DATA_ADAPTER`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`, `VITE_PREVIEW_ORIGIN`). Its policy lists only those origins, so build it with the real ones. The host must answer every unknown path with `/index.html`.

The studio frames the site's `/preview` page. Build the site with `VITE_STUDIO_ORIGIN` set to the studio's origin, so only the studio may frame it. An export has no `/preview` page.

## The deploy-hook idea

Today a person runs the export. To publish a change without that step, run the same export from a job that starts when the site is published: a Supabase database webhook on the publish, or a CI workflow a button triggers, that runs `npm run export -- --adapter=supabase ...` and uploads the folder. This is not built. The studio does not call a hook after Publish.

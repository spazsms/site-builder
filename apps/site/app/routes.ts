import { index, route, type RouteConfig } from "@react-router/dev/routes";
import { getSite } from "./lib/site-data";

const pages = (await getSite()).pages;

// The paths come from the site document, not from files. The splat does not match "/" when
// prerendering, so the home page needs the index route.
export default [
  // Before the splat, which would take it for a page. An export (`SITE_EXPORT`) leaves the studio's
  // preview out, bridge included.
  ...(process.env.SITE_EXPORT ? [] : [route("preview", "routes/preview.tsx")]),
  index("routes/page.tsx", { id: "home" }),
  // With `ssr: false` a route with a loader must have a prerendered path, so a site with only a
  // home page has no splat.
  ...(pages.some((page) => page.path !== "/")
    ? [route("*", "routes/page.tsx", { id: "page" })]
    : []),
] satisfies RouteConfig;

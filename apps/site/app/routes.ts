import { index, route, type RouteConfig } from "@react-router/dev/routes";

// The paths come from the site document, not from files. The splat does not match "/" when
// prerendering, so the home page needs the index route.
export default [
  // Before the splat, which would take it for a page. An export (`SITE_EXPORT`) leaves the studio's
  // preview out, bridge included.
  ...(process.env.SITE_EXPORT ? [] : [route("preview", "routes/preview.tsx")]),
  index("routes/page.tsx", { id: "home" }),
  route("*", "routes/page.tsx", { id: "page" }),
] satisfies RouteConfig;

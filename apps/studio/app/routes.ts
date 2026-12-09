import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/editor.tsx"),
  route("sign-in", "routes/sign-in.tsx"),
] satisfies RouteConfig;

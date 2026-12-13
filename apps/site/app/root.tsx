import type { ReactNode } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData,
} from "react-router";
import { getSite } from "./lib/site-data";
import "./app.css";
import interUrl from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import manropeUrl from "@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?url";
import type { Route } from "./+types/root";

// The self-hosted fonts (see fonts.css). A preload is fetched whether or not the page uses the
// font, so only the fonts the theme names are preloaded.
const FONT_FILES: Record<string, string> = { Inter: interUrl, Manrope: manropeUrl };

export async function loader() {
  const { site, theme } = await getSite();
  const fonts = new Set([theme.fonts.heading, theme.fonts.body]);
  return {
    locale: site.locale,
    preload: [...fonts].flatMap((name) => FONT_FILES[name] ?? []),
  };
}

export function Layout({ children }: { children: ReactNode }) {
  const rootData = useRouteLoaderData<typeof loader>("root");
  return (
    <html lang={rootData?.locale ?? "en"}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* shortcut: no favicon in the schema yet; an empty icon stops the 404 on /favicon.ico. */}
        <link rel="icon" href="data:," />
        {rootData?.preload.map((href) => (
          <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="" />
        ))}
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main>
      <title>{notFound ? "Page not found" : "Something went wrong"}</title>
      <h1>{notFound ? "Page not found" : "Something went wrong"}</h1>
      <p>
        <a href="/">Back to the home page</a>
      </p>
    </main>
  );
}

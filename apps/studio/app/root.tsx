import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { SiteDataRoot } from "@site-builder/sdk/react";
import type { ReactNode } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import { provider, queryClient } from "./lib/data";
import { useSignInWhenSessionEnds } from "./lib/session";
import "./app.css";
import type { Route } from "./+types/root";

export const meta: Route.MetaFunction = () => [
  { title: "Studio" },
  // An admin tool: keep it out of search results.
  { name: "robots", content: "noindex" },
];

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="bg-background font-sans text-sm text-foreground antialiased">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  useSignInWhenSessionEnds();
  return (
    <SiteDataRoot provider={provider} client={queryClient}>
      <TooltipProvider>
        <Outlet />
      </TooltipProvider>
    </SiteDataRoot>
  );
}

export function HydrateFallback() {
  return <p className="p-6 text-muted-foreground">Loading the studio…</p>;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : "Unknown error";
  return (
    <main className="p-6">
      <h1 className="text-lg font-semibold">The studio could not load the draft</h1>
      <p className="mt-2 text-muted-foreground">{message}</p>
    </main>
  );
}

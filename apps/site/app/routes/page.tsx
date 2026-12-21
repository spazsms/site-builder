import { CanvasSite } from "@site-builder/canvas";
import { SiteRenderer } from "@site-builder/renderer";
import { data } from "react-router";
import { useMemo } from "react";
import { registry } from "../lib/registry";
import { createSubmitForm } from "../lib/submit-form";
import { fontPreloads } from "../lib/fonts";
import { getSite } from "../lib/site-data";
import type { Route } from "./+types/page";

export async function loader({ params }: Route.LoaderArgs) {
  const doc = await getSite();
  const path = `/${(params["*"] ?? "").replace(/\/+$/, "")}`;
  const page = doc.pages.find((candidate) => candidate.path === path);
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- React Router's 404 contract
  if (!page) throw data(null, { status: 404 });
  return { doc, page };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [];
  const { title, description } = loaderData.page.seo;
  // Each page preloads only the fonts it draws with: a preload is fetched whether or not it is used.
  const fonts = fontPreloads(loaderData.doc, loaderData.page).map((href) => ({
    tagName: "link" as const,
    rel: "preload",
    href,
    as: "font",
    type: "font/woff2",
    crossOrigin: "",
  }));
  return [{ title }, { name: "description", content: description }, ...fonts];
}

export default function SitePage({ loaderData }: Route.ComponentProps) {
  const { doc, page } = loaderData;
  const submitForm = useMemo(() => createSubmitForm(doc.site.id), [doc.site.id]);
  return page.canvas ? (
    <CanvasSite doc={doc} page={page} submitForm={submitForm} />
  ) : (
    <SiteRenderer doc={doc} page={page} registry={registry} submitForm={submitForm} />
  );
}

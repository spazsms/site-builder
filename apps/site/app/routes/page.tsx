import { blocks } from "@site-builder/blocks";
import { createRegistry, SiteRenderer } from "@site-builder/renderer";
import { data } from "react-router";
import { getSite } from "../lib/site-data";
import type { Route } from "./+types/page";

const registry = createRegistry(blocks);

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
  return [{ title }, { name: "description", content: description }];
}

export default function SitePage({ loaderData }: Route.ComponentProps) {
  return <SiteRenderer doc={loaderData.doc} page={loaderData.page} registry={registry} />;
}

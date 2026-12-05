import { createRegistry, SiteRenderer } from "@site-builder/renderer";
import { migrate } from "@site-builder/schema";
import { renderToStaticMarkup } from "react-dom/server";
import demo from "../../templates/demo.json";
import { blocks } from "./index";

/** Test helper: the markup of the first demo section of a type, on whichever page has it. */
export function renderDemo(type: string): string {
  const doc = migrate(demo);
  const found = doc.pages
    .flatMap((owner) => owner.sections.map((section) => ({ owner, section })))
    .find(({ section }) => section.type === type);
  if (!found) throw new Error(`The demo has no ${type} section`);
  const page = { ...found.owner, sections: [found.section] };
  return renderToStaticMarkup(
    <SiteRenderer doc={doc} page={page} registry={createRegistry(blocks)} />,
  );
}

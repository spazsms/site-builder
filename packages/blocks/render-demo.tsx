import { createRegistry, SiteRenderer } from "@site-builder/renderer";
import { migrate } from "@site-builder/schema";
import { renderToStaticMarkup } from "react-dom/server";
import demo from "../../templates/demo.json";
import { blocks } from "./index";

/** Test helper: the markup of the first demo home-page section of a type. */
export function renderDemo(type: string): string {
  const doc = migrate(demo);
  const section = doc.pages[0]!.sections.find((candidate) => candidate.type === type);
  if (!section) throw new Error(`The demo has no ${type} section`);
  const page = { ...doc.pages[0]!, sections: [section] };
  return renderToStaticMarkup(
    <SiteRenderer doc={doc} page={page} registry={createRegistry(blocks)} />,
  );
}

import type { Page, Section, SiteDocument } from "@site-builder/schema";
import { AssetProvider } from "./assets";
import type { BlockRegistry } from "./registry";
import { ThemeProvider } from "./ThemeProvider";
import { UnknownBlock } from "./UnknownBlock";

function SectionRenderer({ section, registry }: { section: Section; registry: BlockRegistry }) {
  const result = registry.get(section.type)?.resolve(section.id, section.props);
  if (result && "element" in result) return result.element;
  // The reason goes to the console only: visitors never see validation errors.
  console.warn(
    `Section ${section.id} (${section.type}): ${result ? result.error : "unknown block type"}`,
  );
  return <UnknownBlock id={section.id} type={section.type} />;
}

export function SiteRenderer({
  doc,
  page,
  registry,
}: {
  doc: SiteDocument;
  page: Page;
  registry: BlockRegistry;
}) {
  return (
    <ThemeProvider theme={doc.theme}>
      <AssetProvider assets={doc.assets}>
        {page.sections.map((section) => (
          <SectionRenderer key={section.id} section={section} registry={registry} />
        ))}
      </AssetProvider>
    </ThemeProvider>
  );
}

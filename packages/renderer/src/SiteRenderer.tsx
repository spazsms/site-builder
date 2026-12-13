import type { Page, Section, SiteDocument } from "@site-builder/schema";
import { AssetProvider } from "./assets";
import { FormProvider, type SubmitForm } from "./forms";
import { MotionProvider, NoWebglContext } from "./motion";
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
  flags,
  submitForm = null,
}: {
  doc: SiteDocument;
  page: Page;
  registry: BlockRegistry;
  /** Studio preview only: show the reduced-motion and no-WebGL fallbacks. */
  flags?: { reducedMotion?: boolean; noWebgl?: boolean };
  /** How form blocks send. Absent in the studio preview, where forms are shown but not sent. */
  submitForm?: SubmitForm | null;
}) {
  const inMain = page.sections.map((section) => !registry.get(section.type)?.outsideMain);
  const first = inMain.indexOf(true);
  // With nothing but chrome, the last section is taken as the footer.
  const start = first >= 0 ? first : Math.max(page.sections.length - 1, 0);
  const end = first >= 0 ? inMain.lastIndexOf(true) + 1 : start;
  const render = (sections: Page["sections"]) =>
    sections.map((section) => (
      <SectionRenderer key={section.id} section={section} registry={registry} />
    ));
  return (
    <ThemeProvider theme={doc.theme}>
      <MotionProvider level={doc.theme.motion} forceReduced={flags?.reducedMotion}>
        <NoWebglContext value={flags?.noWebgl ?? false}>
          <AssetProvider assets={doc.assets}>
            <FormProvider submit={submitForm}>
              {render(page.sections.slice(0, start))}
              <main id="main-content" tabIndex={-1}>
                {render(page.sections.slice(start, end))}
              </main>
              {render(page.sections.slice(end))}
            </FormProvider>
          </AssetProvider>
        </NoWebglContext>
      </MotionProvider>
    </ThemeProvider>
  );
}

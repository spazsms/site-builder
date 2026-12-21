import {
  AssetProvider,
  FormProvider,
  MotionProvider,
  NoWebglContext,
  ThemeProvider,
  type SubmitForm,
} from "@site-builder/renderer";
import type { Page, SiteDocument } from "@site-builder/schema";
import { firstTitle, FrameView } from "./FrameView";
import { ModalHost } from "./ModalHost";

/** What the studio preview forces, so the fallbacks can be seen. */
export interface Flags {
  reducedMotion?: boolean;
  noWebgl?: boolean;
}

/** A canvas page with the providers every item needs. Draws nothing for a page with no canvas. */
export function CanvasSite({
  doc,
  page,
  submitForm = null,
  flags,
}: {
  doc: SiteDocument;
  page: Page;
  /** How forms send. Absent in the studio preview, where forms are shown but not sent. */
  submitForm?: SubmitForm | null;
  flags?: Flags;
}) {
  if (!page.canvas) return null;
  return (
    <ThemeProvider theme={doc.theme}>
      <MotionProvider level={doc.theme.motion} forceReduced={flags?.reducedMotion}>
        <NoWebglContext value={flags?.noWebgl ?? false}>
          <AssetProvider assets={doc.assets}>
            <FormProvider submit={submitForm}>
              <main id="main-content" tabIndex={-1}>
                {/* A page with no title of its own still has an h1, for screen readers. */}
                {firstTitle(page.canvas) === null && (
                  <h1 className="cv-sr-only">{page.seo.title}</h1>
                )}
                <FrameView doc={doc} frame={page.canvas} />
              </main>
              <ModalHost doc={doc} />
            </FormProvider>
          </AssetProvider>
        </NoWebglContext>
      </MotionProvider>
    </ThemeProvider>
  );
}

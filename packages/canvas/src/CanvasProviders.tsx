import {
  AssetProvider,
  FormProvider,
  MotionProvider,
  NoWebglContext,
  ThemeProvider,
  type SubmitForm,
} from "@site-builder/renderer";
import type { SiteDocument } from "@site-builder/schema";
import type { ReactNode } from "react";

/** What the studio preview forces, so the fallbacks can be seen. */
export interface Flags {
  reducedMotion?: boolean;
  noWebgl?: boolean;
}

/** What every item reads from its surroundings: the theme, motion, WebGL, assets and forms. */
export function CanvasProviders({
  doc,
  submitForm = null,
  flags,
  children,
}: {
  doc: SiteDocument;
  /** How forms send. Absent in the studio, where forms are shown but not sent. */
  submitForm?: SubmitForm | null;
  flags?: Flags;
  children: ReactNode;
}) {
  return (
    <ThemeProvider theme={doc.theme}>
      <MotionProvider level={doc.theme.motion} forceReduced={flags?.reducedMotion}>
        <NoWebglContext value={flags?.noWebgl ?? false}>
          <AssetProvider assets={doc.assets}>
            <FormProvider submit={submitForm}>{children}</FormProvider>
          </AssetProvider>
        </NoWebglContext>
      </MotionProvider>
    </ThemeProvider>
  );
}

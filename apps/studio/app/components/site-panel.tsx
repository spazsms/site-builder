import { FieldForm } from "@site-builder/editor-kit";
import type { Page, Theme } from "@site-builder/schema";
import {
  seoHints,
  seoSchema,
  siteHints,
  siteSchema,
  themeHints,
  themeSchema,
} from "../lib/site-hints";

/** What the right pane shows when no section is selected: the site theme and the page's SEO. */
export function SitePanel({
  siteName,
  theme,
  page,
  readOnly = false,
  onChangeSiteName,
  onChangeTheme,
  onChangeSeo,
}: {
  siteName: string;
  theme: Theme;
  page: Page;
  /** A role that may not change the theme or SEO: the forms show values and refuse edits. */
  readOnly?: boolean;
  onChangeSiteName: (name: string) => void;
  onChangeTheme: (theme: Theme, group: string) => void;
  onChangeSeo: (seo: Page["seo"], group: string) => void;
}) {
  return (
    <div className="grid gap-6 p-4">
      <p className="text-xs text-muted-foreground">Select a section to edit its content.</p>
      <section aria-labelledby="site-heading" className="grid gap-3">
        <h2 id="site-heading" className="text-sm font-semibold">
          Site
        </h2>
        <FieldForm
          schema={siteSchema}
          value={{ name: siteName }}
          hints={siteHints}
          bare
          disabled={readOnly}
          onChange={(next) => onChangeSiteName((next as { name: string }).name)}
        />
      </section>
      <section aria-labelledby="theme-heading" className="grid gap-3 border-t pt-4">
        <h2 id="theme-heading" className="text-sm font-semibold">
          Theme
        </h2>
        <FieldForm
          schema={themeSchema}
          value={theme}
          hints={themeHints}
          bare
          disabled={readOnly}
          onChange={(next, group) => onChangeTheme(next as Theme, group)}
        />
      </section>
      <section aria-labelledby="seo-heading" className="grid gap-3 border-t pt-4">
        <h2 id="seo-heading" className="text-sm font-semibold">
          Page search and sharing
        </h2>
        {/* One form per page, so a draft never carries over to another page. */}
        <FieldForm
          key={page.id}
          schema={seoSchema}
          value={page.seo}
          hints={seoHints}
          bare
          disabled={readOnly}
          onChange={(next, group) => onChangeSeo(next as Page["seo"], group)}
        />
      </section>
    </div>
  );
}

import { blockInspectors, blocks } from "@site-builder/blocks";
import { FieldForm } from "@site-builder/editor-kit";
import type { Page, Section, Theme } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { AssetPicker } from "./asset-picker";
import { SitePanel } from "./site-panel";

/**
 * The right pane: the selected section's name and a form generated from its block's schema. Every
 * change is checked against that schema before it reaches `onChange`.
 */
export function InspectorPane({
  section,
  theme,
  page,
  onChange,
  onChangeTheme,
  onChangeSeo,
  onShowSite,
}: {
  section: Section | null;
  theme: Theme;
  page: Page;
  onChange: (sectionId: string, props: Record<string, unknown>, group: string) => void;
  onChangeTheme: (theme: Theme, group: string) => void;
  onChangeSeo: (seo: Page["seo"], group: string) => void;
  /** Clears the selection, which shows the site panel. */
  onShowSite: () => void;
}) {
  if (!section) {
    return (
      <SitePanel
        theme={theme}
        page={page}
        onChangeTheme={onChangeTheme}
        onChangeSeo={onChangeSeo}
      />
    );
  }
  const block = blocks.find((candidate) => candidate.type === section.type);
  return (
    <div className="grid gap-4 p-4">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">
            {blockInspectors[section.type]?.label ?? section.type}
          </h2>
          <p className="text-xs text-muted-foreground">{section.type}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onShowSite}>
          Site settings
        </Button>
      </header>
      {block ? (
        // One form per section: it keeps its draft only while the same section stays selected.
        <FieldForm
          key={section.id}
          schema={block.schema}
          hints={blockInspectors[section.type]?.fields}
          value={section.props}
          renderAsset={(props) => <AssetPicker {...props} />}
          onChange={(props, group) => onChange(section.id, props as Record<string, unknown>, group)}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          No block is registered for {section.type}, so it cannot be edited here.
        </p>
      )}
    </div>
  );
}

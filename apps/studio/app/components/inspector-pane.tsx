import { blockInspectors, blocks, viewpointListOf } from "@site-builder/blocks";
import { FieldForm } from "@site-builder/editor-kit";
import type { Page, Section, Theme } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { AssetPicker } from "./asset-picker";
import { SitePanel } from "./site-panel";
import { ViewpointCard } from "./viewpoint-card";

/**
 * The right pane: the selected section's name and a form generated from its block's schema. Every
 * change is checked against that schema before it reaches `onChange`.
 */
export function InspectorPane({
  section,
  siteName,
  theme,
  page,
  canEdit,
  canChangeSite,
  onChange,
  onChangeSiteName,
  onChangeTheme,
  onChangeSeo,
  onShowSite,
  viewpoint,
  onSelectViewpoint,
  onChangeViewpoint,
  onMoveViewpoint,
  onDeleteViewpoint,
  onRecapture,
  onAddEntry,
}: {
  section: Section | null;
  siteName: string;
  theme: Theme;
  page: Page;
  /** Edit the section's props and viewpoints (the matrix's "edit" row). */
  canEdit: boolean;
  /** Edit the theme and SEO (the "site" row). */
  canChangeSite: boolean;
  onChange: (sectionId: string, props: Record<string, unknown>, group: string) => void;
  onChangeSiteName: (name: string) => void;
  onChangeTheme: (theme: Theme, group: string) => void;
  onChangeSeo: (seo: Page["seo"], group: string) => void;
  /** Clears the selection, which shows the site panel. */
  onShowSite: () => void;
  /** The selected viewpoint of the selected section, and what the viewpoint card can do. */
  viewpoint: number | null;
  onSelectViewpoint: (index: number) => void;
  onChangeViewpoint: (index: number, value: unknown, group: string) => void;
  onMoveViewpoint: (from: number, to: number) => void;
  onDeleteViewpoint: (index: number) => void;
  /** Reads the preview's camera into the viewpoint. Resolves with why it did not work, or null. */
  onRecapture: (index: number) => Promise<string | null>;
  /** Adds an entry to a block whose entries do not come from the camera (a reveal's sections). */
  onAddEntry: () => void;
}) {
  if (!section) {
    return (
      <SitePanel
        siteName={siteName}
        theme={theme}
        page={page}
        readOnly={!canChangeSite}
        onChangeSiteName={onChangeSiteName}
        onChangeTheme={onChangeTheme}
        onChangeSeo={onChangeSeo}
      />
    );
  }
  const block = blocks.find((candidate) => candidate.type === section.type);
  const fields = blockInspectors[section.type]?.fields;
  // A block whose viewpoint list is hidden from the form gets the viewpoint card instead.
  const list = viewpointListOf(section.type);
  const entries = list && fields?.[list.key]?.hidden ? section.props[list.key] : undefined;
  const viewpoints = Array.isArray(entries) ? (entries as unknown[]) : [];
  const shown =
    list && fields?.[list.key]?.hidden
      ? Math.min(Math.max(viewpoint ?? 0, 0), viewpoints.length - 1)
      : -1;
  const cardHints = list
    ? Object.fromEntries(
        Object.entries(fields ?? {})
          .filter(([path]) => path.startsWith(`${list.key}.`))
          .map(([path, hint]) => [path.slice(list.key.length + 1), hint]),
      )
    : {};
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
          disabled={!canEdit}
          schema={block.schema}
          hints={fields}
          value={section.props}
          renderAsset={(props) => <AssetPicker {...props} />}
          onChange={(props, group) => onChange(section.id, props as Record<string, unknown>, group)}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          No block is registered for {section.type}, so it cannot be edited here.
        </p>
      )}
      {list && fields?.[list.key]?.hidden && (
        <div className="grid gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">{fields[list.key]?.label}</h3>
          {shown < 0 ? (
            <p className="text-sm text-muted-foreground">
              {list.camera
                ? `No ${list.noun}s yet. Turn on Orbit mode, find an angle in the preview, then use the Add button above it.`
                : `No ${list.noun}s yet.`}
            </p>
          ) : (
            <ViewpointCard
              noun={list.noun}
              recaptureLabel={
                section.type === "scene.journey"
                  ? "Use the object's position now"
                  : "Recapture from preview"
              }
              index={shown}
              count={viewpoints.length}
              value={viewpoints[shown]}
              schema={list.schema}
              hints={cardHints}
              readOnly={!canEdit}
              onSelect={onSelectViewpoint}
              onChange={(value, group) => onChangeViewpoint(shown, value, group)}
              onMove={(to) => onMoveViewpoint(shown, to)}
              onDelete={() => onDeleteViewpoint(shown)}
              onRecapture={list.camera ? () => onRecapture(shown) : undefined}
            />
          )}
          {!list.camera && (
            <Button variant="outline" disabled={!canEdit} onClick={onAddEntry}>
              Add {list.noun}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

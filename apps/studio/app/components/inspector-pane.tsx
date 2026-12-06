import { blockInspectors, blocks } from "@site-builder/blocks";
import { FieldForm } from "@site-builder/editor-kit";
import type { Section } from "@site-builder/schema";

/**
 * The right pane: the selected section's name and a form generated from its block's schema. Every
 * change is checked against that schema before it reaches `onChange`.
 */
export function InspectorPane({
  section,
  onChange,
}: {
  section: Section | null;
  onChange: (sectionId: string, props: Record<string, unknown>, group: string) => void;
}) {
  if (!section) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Select a section to edit its content and settings.
      </p>
    );
  }
  const block = blocks.find((candidate) => candidate.type === section.type);
  return (
    <div className="grid gap-4 p-4">
      <header>
        <h2 className="text-sm font-semibold">
          {blockInspectors[section.type]?.label ?? section.type}
        </h2>
        <p className="text-xs text-muted-foreground">{section.type}</p>
      </header>
      {block ? (
        // One form per section: it keeps its draft only while the same section stays selected.
        <FieldForm
          key={section.id}
          schema={block.schema}
          hints={blockInspectors[section.type]?.fields}
          value={section.props}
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

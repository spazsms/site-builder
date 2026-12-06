import { blockLabels, viewpointsOf } from "@site-builder/blocks";
import type { SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { blockChoices } from "../lib/sections";
import { PageDialog, type PageFields } from "./page-dialog";
import { SectionPicker } from "./section-picker";

const pageName = (page: SiteDocument["pages"][number]) => page.seo.title;

/**
 * The left pane: the pages, then the sections of the selected page with the selected one
 * expanded to its viewpoints. It only reads the document and calls back; the route owns the edits.
 */
export function StructurePane({
  doc,
  pageId,
  sectionId,
  viewpoint,
  onSelectPage,
  onSelectSection,
  onSelectViewpoint,
  onAddPage,
  onUpdatePage,
  onRemovePage,
  onAddSection,
}: {
  doc: SiteDocument;
  pageId: string;
  sectionId: string | null;
  viewpoint: number | null;
  onSelectPage: (pageId: string) => void;
  onSelectSection: (sectionId: string) => void;
  onSelectViewpoint: (index: number) => void;
  onAddPage: (fields: PageFields) => void;
  onUpdatePage: (pageId: string, fields: PageFields) => void;
  onRemovePage: (pageId: string) => void;
  onAddSection: (type: string) => void;
}) {
  const [dialog, setDialog] = useState<"add" | "rename" | "section" | null>(null);
  const page = doc.pages.find((p) => p.id === pageId) ?? doc.pages[0]!;

  return (
    <>
      <section aria-labelledby="pages-heading" className="grid gap-1">
        <div className="flex items-center justify-between px-2">
          <h2 id="pages-heading" className="text-xs font-semibold text-muted-foreground">
            Pages
          </h2>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Add page"
            onClick={() => setDialog("add")}
          >
            <Plus />
          </Button>
        </div>
        <ul className="grid gap-0.5">
          {doc.pages.map((p) => {
            const current = p.id === page.id;
            return (
              <li key={p.id} className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-current={current ? "page" : undefined}
                  onClick={() => onSelectPage(p.id)}
                  className={cn(
                    "flex min-w-0 flex-1 items-baseline gap-1.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                    current && "bg-muted font-medium",
                  )}
                >
                  <span className="truncate">{pageName(p)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{p.path}</span>
                </button>
                {current && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Rename ${pageName(p)}`}
                      onClick={() => setDialog("rename")}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${pageName(p)}`}
                      disabled={doc.pages.length === 1}
                      onClick={() => onRemovePage(p.id)}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="sections-heading" className="grid gap-1">
        <h2 id="sections-heading" className="px-2 text-xs font-semibold text-muted-foreground">
          Sections on {pageName(page)}
        </h2>
        {page.sections.length === 0 ? (
          <p className="px-2 py-1.5 text-sm text-muted-foreground">No sections yet.</p>
        ) : (
          <ul className="grid gap-0.5">
            {page.sections.map((section) => {
              const selected = section.id === sectionId;
              const stops = selected ? viewpointsOf(section) : [];
              return (
                <li
                  key={section.id}
                  className={cn(
                    "rounded-lg",
                    selected && "border border-selection bg-selection-tint p-1",
                  )}
                >
                  <button
                    type="button"
                    aria-current={selected ? "true" : undefined}
                    aria-expanded={stops.length > 0 ? true : undefined}
                    onClick={() => onSelectSection(section.id)}
                    className={cn(
                      "flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                      selected && "font-semibold text-selection-strong hover:bg-selection-row",
                    )}
                  >
                    <span className="truncate">{blockLabels[section.type] ?? section.type}</span>
                  </button>
                  {stops.length > 0 && (
                    <ul className="grid gap-0.5 pb-0.5">
                      {stops.map((stop, index) => (
                        <li key={index}>
                          <button
                            type="button"
                            aria-current={viewpoint === index ? "true" : undefined}
                            onClick={() => onSelectViewpoint(index)}
                            className={cn(
                              "w-full rounded-md py-1 pr-2 pl-7 text-left text-[13px] hover:bg-selection-row",
                              viewpoint === index && "bg-selection-row font-medium",
                            )}
                          >
                            {index + 1}. {stop.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Button
          variant="outline"
          className="mt-2 border-dashed"
          onClick={() => setDialog("section")}
        >
          <Plus /> Add section
        </Button>
      </section>

      {dialog === "section" && (
        <SectionPicker
          choices={blockChoices}
          onClose={() => setDialog(null)}
          onChoose={(type) => {
            onAddSection(type);
            setDialog(null);
          }}
        />
      )}
      {dialog === "add" && (
        <PageDialog
          doc={doc}
          onClose={() => setDialog(null)}
          onSubmit={(fields) => {
            onAddPage(fields);
            setDialog(null);
          }}
        />
      )}
      {dialog === "rename" && (
        <PageDialog
          doc={doc}
          page={{ id: page.id, name: pageName(page), path: page.path }}
          onClose={() => setDialog(null)}
          onSubmit={(fields) => {
            onUpdatePage(page.id, fields);
            setDialog(null);
          }}
        />
      )}
    </>
  );
}

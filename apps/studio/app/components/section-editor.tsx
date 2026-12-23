import { useCallback, useEffect, useRef, useState } from "react";
import type { Page, SiteDocument } from "@site-builder/schema";
import { EditorLayout } from "./editor-layout";
import { InspectorPane } from "./inspector-pane";
import { PreviewPane, type PreviewHandle } from "./preview-pane";
import { StructurePane } from "./structure-pane";
import { TopBar } from "./top-bar";
import { PosterCapture } from "../lib/poster-capture";
import { useEditor } from "../lib/editor-store";
import { addCanvasPage, newCanvasPageId } from "../canvas/frames";
import { removePage, updatePage } from "../lib/pages";
import { can } from "../lib/permissions";
import { PREVIEW_ORIGIN } from "../lib/preview-config";
import {
  createSection,
  duplicateSection,
  insertSection,
  moveSection,
  newSectionId,
  removeSection,
  setSectionProps,
} from "../lib/sections";
import {
  addMilestone,
  addRevealSection,
  addRoutePoint,
  addStation,
  DEFAULT_CAMERA,
  moveStation,
  recaptureMilestone,
  recaptureStation,
  removeStation,
  setStation,
} from "../lib/stations";
import type { EditorSession } from "../lib/use-editor-session";
import { SessionDialogs } from "./session-dialogs";

/** The v1 editor: a page of sections, a live preview of the site and an inspector. */
export function SectionEditor({
  session,
  doc,
  page,
}: {
  session: EditorSession;
  doc: SiteDocument;
  page: Page;
}) {
  const { me, role, canEdit, canStructure, canUndo, canRedo, undo, redo } = session;
  const preview = useRef<PreviewHandle>(null);
  const capturePoster = useCallback(
    () => preview.current?.capturePoster() ?? Promise.resolve(null),
    [],
  );
  // Why the last Add did nothing; cleared by the next one.
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const sectionId = useEditor((s) => s.selection.sectionId);
  const viewpoint = useEditor((s) => s.selection.viewpoint);
  const selectSection = useEditor((s) => s.selectSection);
  const selectPage = useEditor((s) => s.selectPage);
  const edit = useEditor((s) => s.edit);
  const selectViewpoint = useEditor((s) => s.selectViewpoint);
  const section = page.sections.find((candidate) => candidate.id === sectionId) ?? null;
  const pageName = page.path === "/" ? "Home" : page.path;
  return (
    <PosterCapture.Provider value={capturePoster}>
      <EditorLayout
        top={
          <TopBar
            siteName={doc.site.name}
            pageName={pageName}
            accent={doc.theme.colors.accent}
            saveStatus={session.saveStatus}
            me={me}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            onOpenMedia={() => session.openDialog("media")}
            onOpenMembers={() => session.openDialog("members")}
            onOpenHistory={() => session.openDialog("history")}
            onOpenSubmissions={() => session.openDialog("submissions")}
            onPublish={() => session.openDialog("publish")}
            onSignOut={session.onSignOut}
          />
        }
        left={
          <StructurePane
            doc={doc}
            pageId={page.id}
            sectionId={sectionId}
            viewpoint={viewpoint}
            readOnly={!canStructure}
            onSelectPage={selectPage}
            onSelectSection={selectSection}
            onSelectViewpoint={selectViewpoint}
            onAddPage={(fields) => {
              // New pages are canvas pages; section pages are only the ones a site already has.
              const id = newCanvasPageId();
              edit((draft) => addCanvasPage(draft, { id, ...fields }), undefined, "structure");
              selectPage(id);
            }}
            onUpdatePage={(id, fields) =>
              edit((draft) => updatePage(draft, id, fields), undefined, "structure")
            }
            onRemovePage={(id) => edit((draft) => removePage(draft, id), undefined, "structure")}
            onMoveSection={(from, to) =>
              edit((draft) => moveSection(draft, page.id, from, to), undefined, "structure")
            }
            onDuplicateSection={(id) => {
              const type = page.sections.find((s) => s.id === id)?.type;
              if (!type) return;
              const copyId = newSectionId(type);
              edit((draft) => duplicateSection(draft, page.id, id, copyId), undefined, "structure");
              selectSection(copyId);
            }}
            onRemoveSection={(id) =>
              edit((draft) => removeSection(draft, page.id, id), undefined, "structure")
            }
            onAddSection={(type) => {
              const added = createSection(type);
              if (!added) return;
              edit(
                (draft) => insertSection(draft, page.id, added, sectionId),
                undefined,
                "structure",
              );
              selectSection(added.id);
            }}
          />
        }
        centre={
          <PreviewPane
            doc={doc}
            title={`${doc.site.name} / ${pageName.replace(/^\//, "")} · draft`}
            pageId={page.id}
            section={section}
            viewpoint={viewpoint}
            onSelect={selectSection}
            onSelectViewpoint={selectViewpoint}
            previewOrigin={PREVIEW_ORIGIN}
            handle={preview}
            notice={notice}
            readOnly={!canEdit}
            onAddFromCamera={(kind, camera) => {
              if (!section) return;
              setNotice(null);
              let added: number | null = null;
              let failure: string | null = null;
              edit((draft) => {
                if (kind === "viewpoint") {
                  // With no viewpoint yet the scene draws nothing to read, so the first starts from a default.
                  added = addStation(draft, page.id, section.id, camera ?? DEFAULT_CAMERA);
                } else if (kind === "milestone") {
                  const result = addMilestone(draft, page.id, section.id, camera?.u ?? null);
                  if ("error" in result) failure = result.error;
                  else added = result.index;
                } else {
                  failure =
                    addRoutePoint(draft, page.id, section.id, camera?.position ?? null)?.error ??
                    null;
                }
              });
              if (failure) setNotice(failure);
              if (added !== null) selectViewpoint(added);
            }}
          />
        }
        right={
          <InspectorPane
            section={section}
            siteName={doc.site.name}
            theme={doc.theme}
            page={page}
            canEdit={canEdit}
            canChangeSite={can(role, "site")}
            onChange={(id, props, group) =>
              edit((draft) => setSectionProps(draft, page.id, id, props), `${id}:${group}`)
            }
            onChangeSiteName={(name) =>
              edit(
                (draft) => {
                  draft.site.name = name;
                },
                "site:name",
                "site",
              )
            }
            onChangeTheme={(theme, group) =>
              edit(
                (draft) => {
                  draft.theme = theme;
                },
                `theme:${group}`,
                "site",
              )
            }
            onChangeSeo={(seo, group) =>
              edit(
                (draft) => {
                  const target = draft.pages.find((p) => p.id === page.id);
                  if (target) target.seo = seo;
                },
                `seo:${page.id}:${group}`,
                "site",
              )
            }
            onShowSite={() => selectSection(null)}
            viewpoint={viewpoint}
            onSelectViewpoint={selectViewpoint}
            onChangeViewpoint={(index, value, group) =>
              section &&
              edit(
                (draft) =>
                  setStation(draft, page.id, section.id, index, value as Record<string, unknown>),
                `${section.id}:stations.${index}.${group}`,
              )
            }
            onMoveViewpoint={(from, to) => {
              if (!section) return;
              edit((draft) => moveStation(draft, page.id, section.id, from, to));
              selectViewpoint(to);
            }}
            onDeleteViewpoint={(index) => {
              if (!section) return;
              edit((draft) => removeStation(draft, page.id, section.id, index));
              selectViewpoint(Math.max(index - 1, 0));
            }}
            onRecapture={async (index) => {
              const camera = await preview.current?.captureCamera();
              if (!camera || !section) {
                return "The preview did not answer. Wait for the scene to load, then try again.";
              }
              let failure: string | null = null;
              edit((draft) => {
                if (section.type === "scene.journey") {
                  failure =
                    recaptureMilestone(draft, page.id, section.id, index, camera.u ?? 0)?.error ??
                    null;
                } else {
                  recaptureStation(draft, page.id, section.id, index, camera);
                }
              });
              return failure;
            }}
            onAddEntry={() => {
              if (!section) return;
              let added: number | null = null;
              edit((draft) => {
                added = addRevealSection(draft, page.id, section.id);
              });
              if (added !== null) selectViewpoint(added);
            }}
          />
        }
      />
      <SessionDialogs session={session} />
    </PosterCapture.Provider>
  );
}

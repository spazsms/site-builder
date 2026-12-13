import { useCallback, useEffect, useRef, useState } from "react";
import { redirect, useNavigate } from "react-router";
import { draftOptions, meOptions, useMe } from "@site-builder/sdk/react";
import { ConflictDialog } from "../components/conflict-dialog";
import { EditorLayout } from "../components/editor-layout";
import { HistoryPanel } from "../components/history-panel";
import { SubmissionsPanel } from "../components/submissions-panel";
import { InspectorPane } from "../components/inspector-pane";
import { MediaLibrary } from "../components/media-library";
import { MembersPanel } from "../components/members-panel";
import { PreviewPane, type PreviewHandle } from "../components/preview-pane";
import { PosterCapture } from "../lib/poster-capture";
import { PublishDialog } from "../components/publish-dialog";
import { StructurePane } from "../components/structure-pane";
import { TopBar } from "../components/top-bar";
import { auth, provider, queryClient, SITE_ID } from "../lib/data";
import { useCanRedo, useCanUndo, useEditor } from "../lib/editor-store";
import { formIdsOf } from "../lib/forms";
import { addPage, newPageId, removePage, updatePage } from "../lib/pages";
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
import { openFor, signOut } from "../lib/session";
import { useAutosave } from "../lib/use-autosave";
import { useEditorShortcuts } from "../lib/use-editor-shortcuts";

// Warm the cache and open the document before the screen renders, so nothing flashes empty.
export async function clientLoader() {
  // Signed out (or not a member): the draft would only answer 401 or 403.
  const me = await queryClient.ensureQueryData(meOptions(provider));
  if (!me) return redirect("/sign-in");
  const draft = await queryClient.ensureQueryData(draftOptions(provider, SITE_ID));
  // Only when nothing is open: a re-run of this loader must not throw away unsaved edits.
  openFor(me.user.id, draft.doc);
  return null;
}

export default function Editor() {
  useEditorShortcuts();
  const navigate = useNavigate();
  const autosave = useAutosave(SITE_ID);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [submissionsOpen, setSubmissionsOpen] = useState(false);
  // The document as last published from here: while it is still open unedited, the badge says so.
  const [publishedDoc, setPublishedDoc] = useState<unknown>(null);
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
  const me = useMe().data;
  const role = me?.role ?? null;
  // The store refuses edits the role may not make; the props below only disable what would be refused.
  const setRole = useEditor((s) => s.setRole);
  useEffect(() => setRole(role), [role, setRole]);
  const canEdit = can(role, "edit");
  const canStructure = can(role, "structure");
  const doc = useEditor((s) => s.doc);
  const sectionId = useEditor((s) => s.selection.sectionId);
  const viewpoint = useEditor((s) => s.selection.viewpoint);
  const selectSection = useEditor((s) => s.selectSection);
  const selectPage = useEditor((s) => s.selectPage);
  const edit = useEditor((s) => s.edit);
  const selectViewpoint = useEditor((s) => s.selectViewpoint);
  const page = useEditor((s) => s.doc?.pages.find((p) => p.id === s.selection.pageId));
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  if (!doc || !page) return null;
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
            saveStatus={
              autosave.status === "saved" && doc === publishedDoc ? "published" : autosave.status
            }
            me={me ?? null}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            onOpenMedia={() => setMediaOpen(true)}
            onOpenMembers={() => setMembersOpen(true)}
            onOpenHistory={() => setHistoryOpen(true)}
            onOpenSubmissions={() => setSubmissionsOpen(true)}
            onPublish={() => setPublishOpen(true)}
            onSignOut={
              auth
                ? async () => {
                    const lose = autosave.status !== "saved";
                    if (lose && !window.confirm("Sign out and lose your unsaved changes?")) return;
                    // Leave first: signed out, the editor's queries would refetch, see no user and
                    // report the session as ended.
                    await navigate("/sign-in");
                    await signOut();
                  }
                : undefined
            }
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
              const id = newPageId();
              edit((draft) => addPage(draft, { id, ...fields }), undefined, "structure");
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
      <MediaLibrary open={mediaOpen} onOpenChange={setMediaOpen} />
      {me && can(role, "members") && (
        <MembersPanel open={membersOpen} onOpenChange={setMembersOpen} siteId={SITE_ID} me={me} />
      )}
      {can(role, "submissions") && (
        <SubmissionsPanel
          open={submissionsOpen}
          onOpenChange={setSubmissionsOpen}
          siteId={SITE_ID}
          forms={doc ? formIdsOf(doc) : []}
        />
      )}
      {can(role, "publish") && (
        <PublishDialog
          open={publishOpen}
          onOpenChange={setPublishOpen}
          siteId={SITE_ID}
          flush={autosave.flush}
          onPublished={() => setPublishedDoc(useEditor.getState().doc)}
        />
      )}
      <HistoryPanel
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        siteId={SITE_ID}
        canRollback={can(role, "publish")}
        unsaved={autosave.status !== "saved"}
        onRolledBack={(rolledBack) => {
          // Open the new draft at once: autosave would otherwise save the old edits over it.
          useEditor.getState().open(rolledBack);
          setPublishedDoc(rolledBack);
          setHistoryOpen(false);
        }}
      />
      <ConflictDialog
        open={autosave.status === "conflict"}
        busy={autosave.resolving}
        failed={autosave.resolveFailed}
        onReload={() => void autosave.reload()}
        onKeepMine={() => void autosave.keepMine()}
      />
    </PosterCapture.Provider>
  );
}

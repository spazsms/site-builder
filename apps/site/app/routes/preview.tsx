import { blockLabels } from "@site-builder/blocks";
import { CanvasSite } from "@site-builder/canvas";
import { connectPreview, type Bridge, type PreviewMessage } from "@site-builder/editor-kit";
import { cameraControl, SiteRenderer, trackProgress } from "@site-builder/renderer";
import type { Page, SiteDocument } from "@site-builder/schema";
import { useEffect, useRef, useState } from "react";
import { OrbitOverlay } from "../components/orbit-overlay";
import { SelectionOverlay } from "../components/selection-overlay";
import { capturePoster } from "../lib/poster";
import { STUDIO_ORIGIN } from "../lib/preview-config";
import { registry } from "../lib/registry";

// The studio draws this page inside an iframe. It never reads data itself: the document arrives
// over the bridge, so it renders nothing on the server or before the studio answers.
export function meta() {
  return [{ title: "Preview" }, { name: "robots", content: "noindex, nofollow" }];
}

// The studio names the page to show; before it does (or if the page is gone) the first one is drawn.
function pageFor(doc: SiteDocument, pageId: string | null): Page | undefined {
  return doc.pages.find((page) => page.id === pageId) ?? doc.pages[0];
}

const sectionElement = (sectionId: string) =>
  document.querySelector(`[data-section-id="${CSS.escape(sectionId)}"]`);

/** Scrolls so the page sits at `progress` through the section, as `trackProgress` reads it. */
function scrollToProgress(sectionId: string, progress: number) {
  const element = sectionElement(sectionId);
  if (!element) return;
  const { top, height } = element.getBoundingClientRect();
  const span = Math.max(0, height - window.innerHeight);
  window.scrollTo({ top: window.scrollY + top + progress * span, behavior: "instant" });
}

export default function PreviewPage() {
  const [doc, setDoc] = useState<SiteDocument | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [flags, setFlags] = useState({ reducedMotion: false, noWebgl: false });
  const bridge = useRef<Bridge<PreviewMessage> | null>(null);

  useEffect(() => {
    const host = connectPreview({
      hostOrigin: STUDIO_ORIGIN,
      onMessage: (message) => {
        if (message.type === "doc") setDoc(message.doc);
        else if (message.type === "page") setPageId(message.pageId);
        else if (message.type === "select") setSelected(message.sectionId);
        else if (message.type === "scrollTo") scrollToProgress(message.sectionId, message.progress);
        else if (message.type === "orbit") cameraControl.enter(message.sectionId);
        else if (message.type === "capture") {
          const pose = cameraControl.capture(message.sectionId);
          const details = cameraControl.details(message.sectionId);
          if (pose && details) {
            host.send({
              type: "camera",
              sectionId: message.sectionId,
              camera: { ...pose, ...details },
            });
          }
        } else if (message.type === "capturePoster") {
          const find = () =>
            sectionElement(message.sectionId)?.querySelector("[data-scene-view]") ?? null;
          void capturePoster(find).then((image) =>
            host.send({ type: "poster", sectionId: message.sectionId, image }),
          );
        } else if (message.type === "flags") {
          setFlags({ reducedMotion: message.reducedMotion, noWebgl: message.noWebgl });
        }
      },
    });
    bridge.current = host;
    // The studio owns the selection: a click only asks, and the answer comes back as `select`.
    const onClick = (event: MouseEvent) => {
      event.preventDefault();
      // Orbit mode's layer takes the pointer; the click that ends a drag is not a selection.
      if ((event.target as Element).closest("[data-orbit-overlay]")) return;
      const section = (event.target as Element).closest<HTMLElement>("[data-section-id]");
      host.send({ type: "select", sectionId: section?.dataset.sectionId ?? null });
    };
    document.addEventListener("click", onClick, true);
    host.send({ type: "ready" });
    return () => {
      document.removeEventListener("click", onClick, true);
      bridge.current = null;
      cameraControl.enter(null);
      host.close();
    };
  }, []);

  // Tells the studio how far the selected section is scrolled, once per frame at most.
  useEffect(() => {
    if (!selected || !doc) return;
    let frame = 0;
    let reported: number | undefined;
    const report = () => {
      frame = 0;
      const rect = sectionElement(selected)?.getBoundingClientRect();
      if (!rect) return;
      const progress = trackProgress(rect.top, rect.height, window.innerHeight);
      if (progress === reported) return;
      reported = progress;
      bridge.current?.send({ type: "scroll", sectionId: selected, progress });
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(report);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [selected, doc]);

  const page = doc && pageFor(doc, pageId);
  if (!doc || !page) return null;
  const type = page.sections.find((section) => section.id === selected)?.type;
  return (
    <>
      {page.canvas ? (
        <CanvasSite doc={doc} page={page} flags={flags} />
      ) : (
        <SiteRenderer doc={doc} page={page} registry={registry} flags={flags} />
      )}
      <SelectionOverlay
        sectionId={selected}
        label={(type && blockLabels[type]) || type || ""}
        version={doc}
      />
      <OrbitOverlay />
    </>
  );
}

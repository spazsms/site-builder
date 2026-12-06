import { blockLabels } from "@site-builder/blocks";
import { connectPreview, type Bridge, type PreviewMessage } from "@site-builder/editor-kit";
import { SiteRenderer, trackProgress } from "@site-builder/renderer";
import type { Page, SiteDocument } from "@site-builder/schema";
import { useEffect, useRef, useState } from "react";
import { SelectionOverlay } from "../components/selection-overlay";
import { STUDIO_ORIGIN } from "../lib/preview-config";
import { registry } from "../lib/registry";

// The studio draws this page inside an iframe. It never reads data itself: the document arrives
// over the bridge, so it renders nothing on the server or before the studio answers.
export function meta() {
  return [{ title: "Preview" }, { name: "robots", content: "noindex, nofollow" }];
}

// shortcut: the page shown is the one holding the selected section, else the first. Step 11 adds
// a page message when the studio needs to show an empty page.
function pageFor(doc: SiteDocument, sectionId: string | null): Page | undefined {
  return (
    doc.pages.find((page) => page.sections.some((section) => section.id === sectionId)) ??
    doc.pages[0]
  );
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
  const [selected, setSelected] = useState<string | null>(null);
  const [flags, setFlags] = useState({ reducedMotion: false, noWebgl: false });
  const bridge = useRef<Bridge<PreviewMessage> | null>(null);

  useEffect(() => {
    const host = connectPreview({
      hostOrigin: STUDIO_ORIGIN,
      onMessage: (message) => {
        if (message.type === "doc") setDoc(message.doc);
        else if (message.type === "select") setSelected(message.sectionId);
        else if (message.type === "scrollTo") scrollToProgress(message.sectionId, message.progress);
        else if (message.type === "flags") {
          setFlags({ reducedMotion: message.reducedMotion, noWebgl: message.noWebgl });
        }
      },
    });
    bridge.current = host;
    // The studio owns the selection: a click only asks, and the answer comes back as `select`.
    const onClick = (event: MouseEvent) => {
      event.preventDefault();
      const section = (event.target as Element).closest<HTMLElement>("[data-section-id]");
      host.send({ type: "select", sectionId: section?.dataset.sectionId ?? null });
    };
    document.addEventListener("click", onClick, true);
    host.send({ type: "ready" });
    return () => {
      document.removeEventListener("click", onClick, true);
      bridge.current = null;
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

  const page = doc && pageFor(doc, selected);
  if (!doc || !page) return null;
  const type = page.sections.find((section) => section.id === selected)?.type;
  return (
    <>
      <SiteRenderer doc={doc} page={page} registry={registry} flags={flags} />
      <SelectionOverlay
        sectionId={selected}
        label={(type && blockLabels[type]) || type || ""}
        version={doc}
      />
    </>
  );
}

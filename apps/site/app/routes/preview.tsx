import { blockLabels } from "@site-builder/blocks";
import { connectPreview } from "@site-builder/editor-kit";
import { SiteRenderer } from "@site-builder/renderer";
import type { Page, SiteDocument } from "@site-builder/schema";
import { useEffect, useState } from "react";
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

export default function PreviewPage() {
  const [doc, setDoc] = useState<SiteDocument | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [flags, setFlags] = useState({ reducedMotion: false, noWebgl: false });

  useEffect(() => {
    const bridge = connectPreview({
      hostOrigin: STUDIO_ORIGIN,
      onMessage: (message) => {
        if (message.type === "doc") setDoc(message.doc);
        else if (message.type === "select") setSelected(message.sectionId);
        else if (message.type === "flags") {
          setFlags({ reducedMotion: message.reducedMotion, noWebgl: message.noWebgl });
        }
      },
    });
    // The studio owns the selection: a click only asks, and the answer comes back as `select`.
    const onClick = (event: MouseEvent) => {
      event.preventDefault();
      const section = (event.target as Element).closest<HTMLElement>("[data-section-id]");
      bridge.send({ type: "select", sectionId: section?.dataset.sectionId ?? null });
    };
    document.addEventListener("click", onClick, true);
    bridge.send({ type: "ready" });
    return () => {
      document.removeEventListener("click", onClick, true);
      bridge.close();
    };
  }, []);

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

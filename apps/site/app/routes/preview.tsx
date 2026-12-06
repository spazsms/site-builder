import { connectPreview } from "@site-builder/editor-kit";
import type { Page, SiteDocument } from "@site-builder/schema";
import { SiteRenderer } from "@site-builder/renderer";
import { useEffect, useState } from "react";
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

  useEffect(() => {
    const bridge = connectPreview({
      hostOrigin: STUDIO_ORIGIN,
      onMessage: (message) => {
        if (message.type === "doc") setDoc(message.doc);
        else if (message.type === "select") setSelected(message.sectionId);
      },
    });
    bridge.send({ type: "ready" });
    return () => bridge.close();
  }, []);

  const page = doc && pageFor(doc, selected);
  return doc && page ? <SiteRenderer doc={doc} page={page} registry={registry} /> : null;
}

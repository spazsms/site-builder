import { connectHost, type Bridge, type HostMessage } from "@site-builder/editor-kit";
import type { SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import { Toggle } from "@site-builder/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@site-builder/ui/components/toggle-group";
import { useEffect, useRef, useState } from "react";

/** The widths the preview draws at. The desktop one gives way to a narrower window. */
const SIZES = { desktop: 1280, tablet: 768, phone: 390 } as const;
type Size = keyof typeof SIZES;

/**
 * The site as a visitor gets it, full screen: the document in the same `/preview` iframe the v1
 * editor uses, in play mode, so links, modals and floating shapes work. Forms check their answers
 * and send nothing. Mounted only while open, so each opening starts from a fresh frame.
 */
export function CanvasPreview({
  open,
  onOpenChange,
  doc,
  pageId,
  previewOrigin,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: SiteDocument;
  pageId: string;
  previewOrigin: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col items-center gap-3 rounded-none border-0 bg-muted p-3 sm:max-w-none"
      >
        <DialogTitle className="sr-only">Preview</DialogTitle>
        <DialogDescription className="sr-only">
          The site as a visitor sees it. Forms are checked but nothing is sent.
        </DialogDescription>
        <PreviewBody
          doc={doc}
          pageId={pageId}
          previewOrigin={previewOrigin}
          onBack={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function PreviewBody({
  doc,
  pageId,
  previewOrigin,
  onBack,
}: {
  doc: SiteDocument;
  pageId: string;
  previewOrigin: string;
  onBack: () => void;
}) {
  const [size, setSize] = useState<Size>("desktop");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [noWebgl, setNoWebgl] = useState(false);
  const iframe = useRef<HTMLIFrameElement>(null);
  const bridge = useRef<Bridge<HostMessage> | null>(null);
  const ready = useRef(false);
  // What the frame needs when it says `ready`, kept where the handshake can read the latest.
  const latest = useRef({ doc, pageId, reducedMotion, noWebgl });
  useEffect(() => {
    latest.current = { doc, pageId, reducedMotion, noWebgl };
  });

  useEffect(() => {
    ready.current = false;
    const host = connectHost({
      iframe: () => iframe.current,
      previewOrigin,
      onMessage: (message) => {
        if (message.type !== "ready") return;
        ready.current = true;
        const now = latest.current;
        host.send({ type: "doc", doc: now.doc });
        host.send({ type: "page", pageId: now.pageId });
        host.send({ type: "flags", reducedMotion: now.reducedMotion, noWebgl: now.noWebgl });
        host.send({ type: "select", sectionId: null });
        host.send({ type: "play", on: true });
      },
    });
    bridge.current = host;
    return () => {
      bridge.current = null;
      host.close();
    };
  }, [previewOrigin]);
  useEffect(() => {
    if (ready.current) bridge.current?.send({ type: "flags", reducedMotion, noWebgl });
  }, [reducedMotion, noWebgl]);

  return (
    <>
      <div className="flex h-12 shrink-0 items-center gap-1 rounded-xl border bg-card px-1.5 text-card-foreground">
        <ToggleGroup
          type="single"
          value={size}
          aria-label="Preview size"
          onValueChange={(value) => value && setSize(value as Size)}
          className="gap-0.5"
        >
          <ToggleGroupItem value="desktop">Desktop</ToggleGroupItem>
          <ToggleGroupItem value="tablet">Tablet</ToggleGroupItem>
          <ToggleGroupItem value="phone">Phone</ToggleGroupItem>
        </ToggleGroup>
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />
        <Toggle pressed={reducedMotion} onPressedChange={setReducedMotion}>
          Reduced motion
        </Toggle>
        <Toggle pressed={noWebgl} onPressedChange={setNoWebgl}>
          No WebGL
        </Toggle>
        <Button onClick={onBack}>Back to editing</Button>
      </div>
      <iframe
        ref={iframe}
        title="Site preview"
        src={`${previewOrigin}/preview`}
        className="min-h-0 w-full flex-1 rounded-xl border-0 bg-white"
        style={{ maxWidth: SIZES[size] }}
      />
    </>
  );
}

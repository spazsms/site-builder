import { connectHost, type Bridge, type HostMessage } from "@site-builder/editor-kit";
import type { SiteDocument } from "@site-builder/schema";
import { Toggle } from "@site-builder/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@site-builder/ui/components/toggle-group";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const DEVICES = {
  desktop: { label: "Desktop, 1440 px wide", width: 1440, icon: Monitor },
  tablet: { label: "Tablet, 768 px wide", width: 768, icon: Tablet },
  phone: { label: "Phone, 390 px wide", width: 390, icon: Smartphone },
} as const;
type Device = keyof typeof DEVICES;

/** Width and height of an element, kept current. Zero until measured (and where there is no ResizeObserver). */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/**
 * The centre pane: a toolbar and the live preview, an iframe of `apps/site`'s `/preview` route.
 * The studio pushes the document, the selection and the flags over the bridge; the preview reports
 * clicks. The page is drawn at the real device width and scaled down to fit the pane, so its
 * media queries answer for that device.
 */
export function PreviewPane({
  doc,
  title,
  sectionId,
  onSelect,
  previewOrigin,
}: {
  doc: SiteDocument;
  /** Shown in the frame's address bar. */
  title: string;
  sectionId: string | null;
  onSelect: (sectionId: string | null) => void;
  previewOrigin: string;
}) {
  const [device, setDevice] = useState<Device>("desktop");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [noWebgl, setNoWebgl] = useState(false);
  const iframe = useRef<HTMLIFrameElement>(null);
  const bridge = useRef<Bridge<HostMessage> | null>(null);
  const ready = useRef(false);
  const [viewport, size] = useSize<HTMLDivElement>();

  // What the preview needs, kept in a ref so the `ready` answer always sends the latest.
  const latest = useRef({ doc, sectionId, reducedMotion, noWebgl, onSelect });
  // Declared before the bridge effect, so on mount it runs first.
  useEffect(() => {
    latest.current = { doc, sectionId, reducedMotion, noWebgl, onSelect };
  });

  useEffect(() => {
    ready.current = false;
    const host = connectHost({
      iframe: () => iframe.current,
      previewOrigin,
      onMessage: (message) => {
        if (message.type === "select") latest.current.onSelect(message.sectionId);
        else if (message.type === "ready") {
          ready.current = true;
          const now = latest.current;
          host.send({ type: "doc", doc: now.doc });
          host.send({ type: "flags", reducedMotion: now.reducedMotion, noWebgl: now.noWebgl });
          host.send({ type: "select", sectionId: now.sectionId });
        }
      },
    });
    bridge.current = host;
    return () => {
      bridge.current = null;
      host.close();
    };
  }, [previewOrigin]);

  // Until the preview says `ready` nothing is listening, so these wait for the handshake above.
  useEffect(() => {
    if (ready.current) bridge.current?.send({ type: "doc", doc });
  }, [doc]);
  useEffect(() => {
    if (ready.current) bridge.current?.send({ type: "select", sectionId });
  }, [sectionId]);
  useEffect(() => {
    if (ready.current) bridge.current?.send({ type: "flags", reducedMotion, noWebgl });
  }, [reducedMotion, noWebgl]);

  const { width } = DEVICES[device];
  const scale = size.width > 0 ? Math.min(1, size.width / width) : 1;

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          value={device}
          onValueChange={(value) => value && setDevice(value as Device)}
          aria-label="Preview size"
          className="bg-card"
        >
          {Object.entries(DEVICES).map(([key, { label, icon: Icon }]) => (
            <ToggleGroupItem key={key} value={key} aria-label={label}>
              <Icon />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Toggle
          variant="outline"
          className="bg-card"
          pressed={reducedMotion}
          onPressedChange={setReducedMotion}
        >
          Reduced motion
        </Toggle>
        <Toggle
          variant="outline"
          className="bg-card"
          pressed={noWebgl}
          onPressedChange={setNoWebgl}
        >
          No WebGL
        </Toggle>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b px-4 py-2 text-center text-xs text-muted-foreground">{title}</div>
        <div
          ref={viewport}
          className="relative h-[calc(100dvh-13rem)] min-h-[420px] overflow-hidden"
        >
          <iframe
            ref={iframe}
            title="Site preview"
            src={`${previewOrigin}/preview`}
            className="absolute top-0 origin-top-left border-0 bg-white"
            style={{
              width,
              height: size.height / scale,
              left: Math.max(0, (size.width - width * scale) / 2),
              transform: `scale(${scale})`,
            }}
          />
        </div>
      </div>
    </div>
  );
}

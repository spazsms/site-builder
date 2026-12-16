import { connectHost, type Bridge, type Camera, type HostMessage } from "@site-builder/editor-kit";
import { viewpointsOf } from "@site-builder/blocks";
import type { Section, SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { Toggle } from "@site-builder/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@site-builder/ui/components/toggle-group";
import { Camera as CameraIcon, Monitor, Orbit, Smartphone, Tablet } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ScrollScrubber } from "./scroll-scrubber";

const DEVICES = {
  desktop: { label: "Desktop, 1440 px wide", width: 1440, icon: Monitor },
  tablet: { label: "Tablet, 768 px wide", width: 768, icon: Tablet },
  phone: { label: "Phone, 390 px wide", width: 390, icon: Smartphone },
} as const;
type Device = keyof typeof DEVICES;

/** What the pane lets its parent do: read the preview's camera for the selected section. */
export interface PreviewHandle {
  /** The camera of the selected scene section, or null if the preview does not answer in time. */
  captureCamera: () => Promise<Camera | null>;
  /** A WebP of the selected scene section as it is drawn now, or null if the preview cannot give one. */
  capturePoster: () => Promise<Blob | null>;
}

/** Blocks whose camera orbit mode can move. */
const ORBITABLE = new Set(["scene.orbit", "scene.journey"]);

/** What a toolbar button adds from the preview's camera. */
export type AddKind = "viewpoint" | "route-point" | "milestone";
const ADDS: Record<string, { kind: AddKind; label: string }[]> = {
  "scene.orbit": [{ kind: "viewpoint", label: "Add viewpoint" }],
  "scene.journey": [
    { kind: "route-point", label: "Add route point" },
    { kind: "milestone", label: "Add milestone" },
  ],
};
const CAPTURE_TIMEOUT_MS = 1500;
// Reading the picture back from a software-drawn canvas took up to 5 s on two CPU cores.
const POSTER_TIMEOUT_MS = 10_000;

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
  pageId,
  section,
  viewpoint,
  onSelect,
  onSelectViewpoint,
  previewOrigin,
  handle,
  onAddFromCamera,
  readOnly = false,
  notice,
}: {
  doc: SiteDocument;
  /** Shown in the frame's address bar. */
  title: string;
  /** The page to draw. */
  pageId: string;
  /** The selected section, if any. */
  section: Section | null;
  /** Index of the selected viewpoint in that section. */
  viewpoint: number | null;
  onSelect: (sectionId: string | null) => void;
  onSelectViewpoint: (index: number) => void;
  previewOrigin: string;
  handle?: Ref<PreviewHandle>;
  /** An Add button was pressed: called with the preview's camera, or null if the preview did not answer. */
  onAddFromCamera?: (kind: AddKind, camera: Camera | null) => void;
  /** A role that may not edit: the Add buttons are not drawn (orbit mode and capture-free viewing stay). */
  readOnly?: boolean;
  /** Why the last add did nothing, shown under the toolbar. */
  notice?: string | null;
}) {
  const sectionId = section?.id ?? null;
  const [device, setDevice] = useState<Device>("desktop");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [noWebgl, setNoWebgl] = useState(false);
  // The section orbit mode is on for: choosing another section leaves it.
  const [orbitFor, setOrbitFor] = useState<string | null>(null);
  // Resolves the pending `captureCamera`, answered by the preview's `camera` message.
  const pendingCapture = useRef<((camera: Camera | null) => void) | null>(null);
  const pendingPoster = useRef<((image: Blob | null) => void) | null>(null);
  // The preview's last scroll report, and the value being dragged while the slider is held.
  const [report, setReport] = useState<{ sectionId: string; progress: number } | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const bridge = useRef<Bridge<HostMessage> | null>(null);
  const ready = useRef(false);
  const [viewport, size] = useSize<HTMLDivElement>();

  // What the preview needs, kept in a ref so the `ready` answer always sends the latest.
  const latest = useRef({ doc, pageId, sectionId, reducedMotion, noWebgl, onSelect });
  // Declared before the bridge effect, so on mount it runs first.
  useEffect(() => {
    latest.current = { doc, pageId, sectionId, reducedMotion, noWebgl, onSelect };
  });
  const viewpoints = section ? viewpointsOf(section) : [];
  const viewpointsRef = useRef(viewpoints);
  useEffect(() => {
    viewpointsRef.current = viewpoints;
  });

  useEffect(() => {
    ready.current = false;
    const host = connectHost({
      iframe: () => iframe.current,
      previewOrigin,
      onMessage: (message) => {
        if (message.type === "select") latest.current.onSelect(message.sectionId);
        else if (message.type === "scroll") setReport(message);
        else if (message.type === "camera") pendingCapture.current?.(message.camera);
        else if (message.type === "poster") pendingPoster.current?.(message.image);
        else if (message.type === "ready") {
          ready.current = true;
          const now = latest.current;
          host.send({ type: "doc", doc: now.doc });
          host.send({ type: "page", pageId: now.pageId });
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
    if (ready.current) bridge.current?.send({ type: "page", pageId });
  }, [pageId]);
  useEffect(() => {
    if (ready.current) bridge.current?.send({ type: "select", sectionId });
  }, [sectionId]);
  useEffect(() => {
    if (ready.current) bridge.current?.send({ type: "flags", reducedMotion, noWebgl });
  }, [reducedMotion, noWebgl]);
  // A viewpoint chosen anywhere (the markers, later the tree and cards) scrolls the preview to it.
  useEffect(() => {
    const stop = viewpoint === null ? undefined : viewpointsRef.current[viewpoint];
    if (ready.current && sectionId && stop) {
      bridge.current?.send({ type: "scrollTo", sectionId, progress: stop.progress });
    }
  }, [sectionId, viewpoint]);

  // Orbit mode belongs to one section: leaving it (or the block) switches it off.
  const orbitable = !!section && ORBITABLE.has(section.type);
  const orbiting = orbitable && orbitFor === sectionId;
  useEffect(() => {
    if (ready.current)
      bridge.current?.send({ type: "orbit", sectionId: orbiting ? sectionId : null });
  }, [orbiting, sectionId]);
  const captureNow = () =>
    new Promise<Camera | null>((resolve) => {
      const id = latest.current.sectionId;
      if (!id || !bridge.current) return resolve(null);
      const timer = setTimeout(() => finish(null), CAPTURE_TIMEOUT_MS);
      const finish = (camera: Camera | null) => {
        clearTimeout(timer);
        pendingCapture.current = null;
        resolve(camera);
      };
      pendingCapture.current = finish;
      bridge.current.send({ type: "capture", sectionId: id });
    });
  const posterNow = () =>
    new Promise<Blob | null>((resolve) => {
      const id = latest.current.sectionId;
      if (!id || !bridge.current) return resolve(null);
      const timer = setTimeout(() => finish(null), POSTER_TIMEOUT_MS);
      const finish = (image: Blob | null) => {
        clearTimeout(timer);
        pendingPoster.current = null;
        resolve(image);
      };
      pendingPoster.current = finish;
      bridge.current.send({ type: "capturePoster", sectionId: id });
    });
  useImperativeHandle(handle, () => ({ captureCamera: captureNow, capturePoster: posterNow }));

  const scrollTo = (progress: number) => {
    if (sectionId) bridge.current?.send({ type: "scrollTo", sectionId, progress });
  };
  const progress = scrub ?? (report?.sectionId === sectionId ? report.progress : 0);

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
        {orbitable && (
          <>
            <Toggle
              variant="outline"
              className="ml-auto border-selection/40 bg-selection-tint text-selection-strong data-[state=on]:bg-selection data-[state=on]:text-white"
              pressed={orbiting}
              onPressedChange={(on) => setOrbitFor(on ? sectionId : null)}
            >
              <Orbit /> Orbit mode
            </Toggle>
            {onAddFromCamera &&
              !readOnly &&
              ADDS[section.type]?.map(({ kind, label }) => (
                <Button
                  key={kind}
                  className="bg-selection text-white hover:bg-selection-strong"
                  onClick={() => void captureNow().then((camera) => onAddFromCamera(kind, camera))}
                >
                  <CameraIcon /> {label}
                </Button>
              ))}
          </>
        )}
      </div>
      {notice && (
        <p role="alert" className="text-sm text-destructive">
          {notice}
        </p>
      )}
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
      {section && viewpoints.length > 0 && (
        <ScrollScrubber
          viewpoints={viewpoints}
          progress={progress}
          hold={typeof section.props["hold"] === "number" ? section.props["hold"] : undefined}
          selected={viewpoint}
          onScrub={(value) => {
            setScrub(value);
            scrollTo(value);
          }}
          onScrubEnd={() => setScrub(null)}
          onSelectViewpoint={(index) => {
            onSelectViewpoint(index);
            // Also here, not only in the effect: choosing the same marker again must scroll back.
            const stop = viewpoints[index];
            if (stop) scrollTo(stop.progress);
          }}
        />
      )}
    </div>
  );
}

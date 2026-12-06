import { cameraControl, orbitBy, panBy, zoomBy } from "@site-builder/renderer";
import { useEffect, useRef, useSyncExternalStore } from "react";

/** Degrees of turn per pixel dragged. */
const DEGREES_PER_PIXEL = 0.4;
/** Share of the distance that fills the view's height at the scene camera's 35 degree field of view. */
const VIEW_FRACTION = 2 * Math.tan((35 / 2) * (Math.PI / 180));

/**
 * Studio orbit mode: a layer over the preview that turns drags into camera moves for the section
 * the studio chose (drag to orbit, shift-drag or right-drag to pan, wheel to zoom). It exists only
 * in the preview route, so the published site carries none of it.
 */
export function OrbitOverlay() {
  const active = useSyncExternalStore(cameraControl.subscribe, cameraControl.active, () => null);
  const layer = useRef<HTMLDivElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  // React registers wheel listeners as passive, which cannot stop the page from scrolling.
  useEffect(() => {
    const element = layer.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      cameraControl.change((pose) => zoomBy(pose, Math.exp(event.deltaY * 0.001)));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [active]);

  if (!active) return null;
  return (
    <div
      ref={layer}
      data-orbit-overlay=""
      role="application"
      aria-label="Orbit the camera: drag to turn, shift-drag to pan, scroll to zoom"
      className="fixed inset-0 z-[40] cursor-grab touch-none select-none active:cursor-grabbing"
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        last.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
      onPointerMove={(event) => {
        if (!last.current) return;
        const dx = event.clientX - last.current.x;
        const dy = event.clientY - last.current.y;
        last.current = { x: event.clientX, y: event.clientY };
        if (event.shiftKey || event.buttons === 2) {
          const k = VIEW_FRACTION / window.innerHeight;
          cameraControl.change((pose) => panBy(pose, -dx * k, dy * k));
        } else {
          cameraControl.change((pose) =>
            orbitBy(pose, dx * DEGREES_PER_PIXEL, dy * DEGREES_PER_PIXEL),
          );
        }
      }}
    >
      <p className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-4 py-2 text-sm text-white">
        Drag to orbit · scroll to zoom · shift-drag to pan
      </p>
    </div>
  );
}

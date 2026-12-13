import { View } from "@react-three/drei";
import { Canvas, useFrame, useThree, type CanvasProps } from "@react-three/fiber";
import {
  Component,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { sceneStore } from "./sceneStore.ts";

class Boundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override componentDidCatch(error: unknown) {
    console.warn("The 3D canvas failed", error);
    sceneStore.fail();
  }
  override render() {
    return this.state.broken ? null : this.props.children;
  }
}

/** Frames averaged before the pixel ratio is judged. */
const WINDOW = 30;
/** A window slower than this (under 30 frames a second) costs half a pixel of ratio... */
const SLOW = 1 / 30;
/** ...and one under 15 frames a second goes straight to 1. */
const VERY_SLOW = 1 / 15;

/**
 * Lowers the shared canvas's pixel ratio, half a step at a time down to 1, while the measured frame
 * time is slow: a phone that reports plenty of cores but cannot keep up still gets a smooth scene.
 * It never raises it again (a ratio that bounces looks worse than a steady low one). With `?perf`
 * in the address, the frame time and ratio show in the corner, for tuning.
 */
function Pace({ active }: { active: boolean }) {
  const setDpr = useThree((state) => state.setDpr);
  const sampling = useRef({ sum: 0, frames: 0, skip: true });
  const readout = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // The first frame after a pause carries the whole pause in its delta.
    sampling.current = { sum: 0, frames: 0, skip: true };
  }, [active]);

  useEffect(() => {
    if (!new URLSearchParams(location.search).has("perf")) return;
    const element = document.createElement("div");
    element.setAttribute("data-perf", "");
    element.setAttribute("aria-hidden", "true");
    element.style.cssText =
      "position:fixed;right:8px;bottom:8px;z-index:50;padding:4px 8px;font:12px monospace;color:#fff;background:#000a;pointer-events:none";
    document.body.append(element);
    readout.current = element;
    return () => element.remove();
  }, []);

  useFrame((state, delta) => {
    const sample = sampling.current;
    if (sample.skip) {
      sample.skip = false;
      return;
    }
    sample.sum += delta;
    if (++sample.frames < WINDOW) return;
    const average = sample.sum / sample.frames;
    const dpr = state.viewport.dpr;
    const next = average > VERY_SLOW ? 1 : average > SLOW ? Math.max(1, dpr - 0.5) : dpr;
    if (next !== dpr) setDpr(next);
    if (readout.current) {
      readout.current.textContent = `${(average * 1000).toFixed(1)} ms · dpr ${next}`;
    }
    sample.sum = 0;
    sample.frames = 0;
  });
  return null;
}

function SharedCanvas({ dpr, active }: { dpr: CanvasProps["dpr"]; active: boolean }) {
  return createPortal(
    <Boundary>
      <Canvas
        aria-hidden="true"
        dpr={dpr}
        frameloop={active ? "always" : "never"}
        onCreated={({ gl }) =>
          gl.domElement.addEventListener("webglcontextlost", () => sceneStore.fail())
        }
        // Hidden while idle, so a stopped loop cannot leave an old frame over the page.
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 10,
          pointerEvents: "none",
          visibility: active ? "visible" : "hidden",
        }}
      >
        <Pace active={active} />
        <View.Port />
      </Canvas>
    </Boundary>,
    document.body,
  );
}

/**
 * A rectangle of the page that shows its own 3D scene. All views draw on one shared canvas laid
 * over the page, so put text that must stay readable above `z-index: 10`. Browser only: load it
 * lazily. React context does not cross into the scene, so pass what it needs as props.
 */
export function SceneView({
  className,
  dpr = [1, 2],
  onError,
  children,
}: {
  className?: string;
  /** Pixel ratio of the shared canvas, taken from the view that hosts it. */
  dpr?: CanvasProps["dpr"];
  /** Called if WebGL fails, so the caller can show its fallback. */
  onError?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const area = useRef<HTMLDivElement>(null);
  const { host, active, failed } = useSyncExternalStore(sceneStore.subscribe, sceneStore.snapshot);
  const report = useEffectEvent(() => onError?.());

  useEffect(() => {
    const element = area.current!;
    const unregister = sceneStore.register(id);
    const observer = new IntersectionObserver(
      ([entry]) => sceneStore.setVisible(id, Boolean(entry?.isIntersecting)),
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      unregister();
    };
  }, [id]);

  useEffect(() => {
    if (failed) report();
  }, [failed]);

  return (
    <div ref={area} className={className} data-scene-view="">
      <View style={{ width: "100%", height: "100%" }}>{children}</View>
      {host === id && !failed && <SharedCanvas dpr={dpr} active={active} />}
    </div>
  );
}

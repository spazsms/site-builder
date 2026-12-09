import { View } from "@react-three/drei";
import { Canvas, type CanvasProps } from "@react-three/fiber";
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

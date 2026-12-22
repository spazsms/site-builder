import { Canvas, useThree, type CanvasProps } from "@react-three/fiber";
import { Component, useLayoutEffect, type ReactNode } from "react";
import type { PerspectiveCamera } from "three";
import { frameItem } from "./itemCamera.ts";
import { Model } from "./Model.tsx";
import { StudioLight } from "./StudioLight.tsx";

class Boundary extends Component<
  { onError: () => void; children: ReactNode },
  { broken: boolean }
> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override componentDidCatch(error: unknown) {
    console.warn("The 3D canvas failed", error);
    this.props.onError();
  }
  override render() {
    return this.state.broken ? null : this.props.children;
  }
}

function Framing() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    if (!size.width || !size.height) return;
    frameItem(camera, size.width / size.height);
    invalidate();
  }, [camera, size, invalidate]);
  return null;
}

/**
 * One model on a canvas of its own, which fills its parent. It draws only when something changes.
 * Browser only: load it lazily.
 */
export function ItemScene({
  url,
  turn,
  dpr,
  onReady,
  onError,
}: {
  url: string;
  /** Radians round the upright axis. */
  turn: number;
  dpr: CanvasProps["dpr"];
  onReady: () => void;
  onError: () => void;
}) {
  return (
    <Boundary onError={onError}>
      <Canvas
        frameloop="demand"
        dpr={dpr}
        // Its own size, not the size on screen: the studio scales the page it is on.
        resize={{ offsetSize: true }}
        onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", onError)}
      >
        <Framing />
        <StudioLight />
        <group rotation-y={turn}>
          <Model url={url} onReady={onReady} onError={onError} />
        </group>
      </Canvas>
    </Boundary>
  );
}

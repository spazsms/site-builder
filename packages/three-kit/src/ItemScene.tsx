import { Canvas, useThree, type CanvasProps } from "@react-three/fiber";
import { Component, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Group, PerspectiveCamera } from "three";
import { frameItem } from "./itemCamera.ts";
import { Model } from "./Model.tsx";
import { explodable, tintable } from "./parts.ts";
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

interface Posing {
  /** How far the parts are pulled apart, from 0 to 1. */
  apart: number;
  /** The colour of the chosen swatch; null leaves the model's own. */
  tint: string | null;
}

function Posed({
  url,
  apart,
  tint,
  onReady,
  onError,
}: Posing & { url: string; onReady: (parts: number) => void; onError: () => void }) {
  const [model, setModel] = useState<Group>();
  const rig = useMemo(
    () => model && { explode: explodable(model), paint: tintable(model) },
    [model],
  );
  const group = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    if (!rig || !group.current) return;
    group.current.scale.setScalar(rig.explode.at(apart));
    rig.paint(tint);
    invalidate();
  }, [rig, apart, tint, invalidate]);
  return (
    <group ref={group}>
      <Model
        url={url}
        onReady={(loaded) => {
          setModel(loaded);
          onReady(explodable(loaded).count);
        }}
        onError={onError}
      />
    </group>
  );
}

/**
 * One model on a canvas of its own, which fills its parent. It draws only when something changes.
 * Browser only: load it lazily.
 */
export function ItemScene({
  url,
  turn,
  dpr,
  apart,
  tint,
  onReady,
  onError,
}: Posing & {
  url: string;
  /** Radians round the upright axis. */
  turn: number;
  dpr: CanvasProps["dpr"];
  /** The model is in, with this many parts. */
  onReady: (parts: number) => void;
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
          <Posed url={url} apart={apart} tint={tint} onReady={onReady} onError={onError} />
        </group>
      </Canvas>
    </Boundary>
  );
}

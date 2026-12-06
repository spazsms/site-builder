import { PerspectiveCamera } from "@react-three/drei";
import type { ComponentProps } from "react";
import { Model } from "./Model.tsx";
import { OrbitRig } from "./rigs/OrbitRig.tsx";
import { SceneView } from "./SceneView.tsx";
import { StudioLight } from "./StudioLight.tsx";

/** A lit model with an orbit camera, in its own view on the shared canvas. */
export function OrbitScene({
  url,
  onReady,
  onError,
  className,
  dpr,
  ...rig
}: ComponentProps<typeof OrbitRig> & {
  url: string;
  onReady?: () => void;
  onError?: (error?: unknown) => void;
  className?: string;
  dpr?: ComponentProps<typeof SceneView>["dpr"];
}) {
  return (
    <SceneView className={className} dpr={dpr} onError={onError}>
      <PerspectiveCamera makeDefault fov={35} near={0.1} far={200} />
      <StudioLight />
      <Model url={url} onReady={onReady} onError={onError} />
      <OrbitRig {...rig} />
    </SceneView>
  );
}

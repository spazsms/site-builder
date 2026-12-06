import { PerspectiveCamera } from "@react-three/drei";
import type { ComponentProps } from "react";
import { Model } from "./Model.tsx";
import { REVEAL_DISTANCE, REVEAL_FOV, RevealRig } from "./rigs/RevealRig.tsx";
import { SceneView } from "./SceneView.tsx";
import { StudioLight } from "./StudioLight.tsx";

/**
 * A lit model that crosses its view as you scroll. The view is transparent, so text placed
 * under the shared canvas shows through wherever the model is not.
 */
export function RevealScene({
  url,
  onReady,
  onError,
  className,
  dpr,
  ...rig
}: Omit<ComponentProps<typeof RevealRig>, "children"> & {
  url: string;
  onReady?: () => void;
  onError?: (error?: unknown) => void;
  className?: string;
  dpr?: ComponentProps<typeof SceneView>["dpr"];
}) {
  return (
    <SceneView className={className} dpr={dpr} onError={onError}>
      <PerspectiveCamera
        makeDefault
        fov={REVEAL_FOV}
        near={0.1}
        far={200}
        position={[0, 0, REVEAL_DISTANCE]}
      />
      <StudioLight />
      <RevealRig {...rig}>
        <Model url={url} onReady={onReady} onError={onError} />
      </RevealRig>
    </SceneView>
  );
}

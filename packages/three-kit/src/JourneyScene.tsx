import { PerspectiveCamera } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef, type ComponentProps } from "react";
import { InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { Model } from "./Model.tsx";
import { buildRoute } from "./rigs/journey.ts";
import { JourneyRig } from "./rigs/JourneyRig.tsx";
import type { Vec3 } from "./rigs/orbit.ts";
import { SceneView } from "./SceneView.tsx";
import { StudioLight } from "./StudioLight.tsx";

const PILLARS = 28;
/** How far the pillars stand from the route, so the chase camera never meets one. */
const CLEARANCE = 8;

/** Tall boxes along both sides of the route: something to fly past, so the speed shows. */
function Pillars({ route, floor }: { route: readonly Vec3[]; floor: number }) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const curve = buildRoute(route);
    const matrix = new Matrix4();
    const up = new Vector3(0, 1, 0);
    for (let i = 0; i < PILLARS; i++) {
      const u = (i + 0.5) / PILLARS;
      const point = curve.getPointAt(u);
      const side = new Vector3().crossVectors(curve.getTangentAt(u), up).normalize();
      // Alternating sides, with a repeating spread in distance and height instead of randomness.
      const sign = i % 2 === 0 ? 1 : -1;
      const height = 3 + ((i * 7) % 5);
      point.addScaledVector(side, sign * (CLEARANCE + ((i * 3) % 4) * 1.5));
      matrix.compose(
        new Vector3(point.x, floor + height / 2, point.z),
        new Quaternion(),
        new Vector3(1, height, 1),
      );
      mesh.current!.setMatrixAt(i, matrix);
    }
    mesh.current!.instanceMatrix.needsUpdate = true;
  }, [route, floor]);

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, PILLARS]}>
      <boxGeometry />
      <meshStandardMaterial color="#8a8d93" roughness={0.8} />
    </instancedMesh>
  );
}

/** A drone flying a route, with a chase camera, fog, a grid floor and a landing pad at the end. */
export function JourneyScene({
  url,
  fog = "#131415",
  onReady,
  onError,
  className,
  dpr,
  route,
  ...rig
}: Omit<ComponentProps<typeof JourneyRig>, "children"> & {
  url: string;
  /** Colour the distance fades to. Match the page background. */
  fog?: string;
  onReady?: () => void;
  onError?: (error?: unknown) => void;
  className?: string;
  dpr?: ComponentProps<typeof SceneView>["dpr"];
}) {
  // The floor sits just under the lowest point of the route, with the pad at its end.
  const floor = useMemo(() => Math.min(...route.map((point) => point[1])) - 0.9, [route]);
  const end = route[route.length - 1] ?? [0, 0, 0];
  return (
    <SceneView className={className} dpr={dpr} onError={onError}>
      <PerspectiveCamera makeDefault fov={35} near={0.1} far={200} />
      <fog attach="fog" args={[fog, 14, 90]} />
      <StudioLight />
      <gridHelper args={[240, 120, "#9a9da4", "#686b72"]} position={[end[0], floor, end[2]]} />
      <mesh position={[end[0], floor + 0.04, end[2]]}>
        <cylinderGeometry args={[2.6, 2.6, 0.08, 48]} />
        <meshStandardMaterial color="#e4e2dc" roughness={0.6} />
      </mesh>
      <Pillars route={route} floor={floor} />
      <JourneyRig route={route} {...rig}>
        <Model url={url} onReady={onReady} onError={onError} />
      </JourneyRig>
    </SceneView>
  );
}

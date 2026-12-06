export { damp, SMOOTHING, type Smoothing } from "./damp.ts";
export { loadModel, parseModel } from "./loadModel.ts";
export { Model } from "./Model.tsx";
export { JourneyScene } from "./JourneyScene.tsx";
export { MODEL_SIZE, normalizeModel } from "./normalize.ts";
export { OrbitScene } from "./OrbitScene.tsx";
export { RevealScene } from "./RevealScene.tsx";
export {
  buildRoute,
  chaseCamera,
  dampJourney,
  journeyGoal,
  type ChaseOffset,
  type JourneyMilestone,
  type JourneyPose,
} from "./rigs/journey.ts";
export { JourneyRig } from "./rigs/JourneyRig.tsx";
export {
  cameraPosition,
  dampPose,
  framing,
  NARROW_WIDTH,
  orbitGoal,
  type OrbitPose,
  type OrbitStation,
  type Vec3,
} from "./rigs/orbit.ts";
export { OrbitRig } from "./rigs/OrbitRig.tsx";
export {
  dampReveal,
  revealFrames,
  revealGoal,
  type RevealAlign,
  type RevealPose,
  type RevealSection,
} from "./rigs/reveal.ts";
export { RevealRig } from "./rigs/RevealRig.tsx";
export { SceneView } from "./SceneView.tsx";
export { StudioLight } from "./StudioLight.tsx";

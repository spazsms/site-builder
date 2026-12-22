import {
  ACESFilmicToneMapping,
  DirectionalLight,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
  Mesh,
  type BufferGeometry,
  type Material,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { frameItem } from "./itemCamera.ts";
import { loadModel } from "./loadModel.ts";

/**
 * A still picture of a model, as an object item first draws it: a WebP of `width` by `height` px on
 * a clear ground. Browser only. Rejects without WebGL or when the model cannot be read.
 */
export async function renderStill(url: string, width: number, height: number): Promise<Blob> {
  const model = await loadModel(url);
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  const generator = new PMREMGenerator(renderer);
  const room = generator.fromScene(new RoomEnvironment(), 0.04);
  try {
    renderer.setSize(width, height, false);
    const scene = new Scene();
    scene.environment = room.texture;
    // The same light as `StudioLight`, and the same tone mapping as a fiber canvas.
    renderer.toneMapping = ACESFilmicToneMapping;
    const light = new DirectionalLight(undefined, 1.5);
    light.position.set(4, 6, 5);
    scene.add(light, model);
    const camera = new PerspectiveCamera();
    frameItem(camera, width / height);
    renderer.render(scene, camera);
    return await new Promise<Blob>((done, fail) =>
      renderer.domElement.toBlob(
        (blob) => (blob ? done(blob) : fail(new Error("The picture could not be saved."))),
        "image/webp",
        0.9,
      ),
    );
  } finally {
    model.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      (object.geometry as BufferGeometry).dispose();
      for (const material of [object.material as Material | Material[]].flat()) material.dispose();
    });
    room.dispose();
    generator.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

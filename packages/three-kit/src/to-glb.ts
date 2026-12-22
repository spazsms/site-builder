// Turns the other 3D formats into the one the site stores, in the browser. A model may name other
// files: they are looked up only among the ones chosen with it, so nothing inside a file can make
// the browser fetch an address.
import { LoadingManager, Mesh, MeshStandardMaterial, type Material, type Object3D } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MTLLoader } from "three/addons/loaders/MTLLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { USDLoader } from "three/addons/loaders/USDLoader.js";

/** The same ceiling as an upload: more would be refused after the work. */
const MAX_BYTES = 50_000_000;
const MODEL = /\.(gltf|obj|usdz)$/i;
/** `data:` and `blob:` are bytes already here; any other scheme, or `//host`, is somewhere else. */
const HERE = /^(data|blob):/i;
const ELSEWHERE = /^([a-z][a-z0-9+.-]+:|\/\/)/i;

const baseName = (address: string) => {
  const name = address.split(/[\\/]/).pop()!;
  try {
    return decodeURIComponent(name).toLowerCase();
  } catch {
    return name.toLowerCase();
  }
};

/** Trimmed here, not by a pattern: `\s+(.+?)\s*$` takes quadratic time on a run of spaces. */
const lines = (text: string) => text.split(/[\r\n]/).map((line) => line.trim());

/** One GLB from a `.gltf`, `.obj` or `.usdz` and the files chosen with it. */
export async function toGlb(files: File[]): Promise<File> {
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > MAX_BYTES) {
    throw new Error(`These files are over ${MAX_BYTES / 1_000_000} MB together.`);
  }
  const models = files.filter((file) => MODEL.test(file.name));
  const [model] = models;
  if (!model || models.length > 1) throw new Error("Choose one model at a time.");

  const byName = new Map(files.map((file) => [baseName(file.name), file]));
  const find = (address: string): File => {
    if (ELSEWHERE.test(address)) {
      throw new Error(`${model.name} points to a web address. Choose its files with it instead.`);
    }
    const file = byName.get(baseName(address));
    if (!file) {
      throw new Error(`${baseName(address)} is missing. Choose it together with the model.`);
    }
    return file;
  };

  const urls: string[] = [];
  const manager = new LoadingManager();
  // Every address a loader asks for passes here; what was not chosen reads as nothing.
  manager.setURLModifier((address) => {
    if (HERE.test(address)) return address;
    if (ELSEWHERE.test(address) || !byName.has(baseName(address))) return "data:,";
    const url = URL.createObjectURL(byName.get(baseName(address))!);
    urls.push(url);
    return url;
  });
  // Resolves once every file a loader started on (a picture, say) is in.
  const settled = new Promise<void>((done) => (manager.onLoad = done));
  manager.itemStart(model.name);

  try {
    const scene = await load(model, manager, find);
    manager.itemEnd(model.name);
    await settled;
    const glb = (await new GLTFExporter().parseAsync(scene, { binary: true })) as ArrayBuffer;
    return new File([glb], `${model.name.replace(MODEL, "")}.glb`, { type: "model/gltf-binary" });
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}

async function load(
  model: File,
  manager: LoadingManager,
  find: (address: string) => File,
): Promise<Object3D> {
  const kind = model.name.split(".").pop()!.toLowerCase();
  if (kind === "usdz") {
    const data = await model.arrayBuffer();
    return new Promise((done, fail) => new USDLoader(manager).parse(data, "", done, fail));
  }
  const text = await model.text();
  if (kind === "gltf") {
    const json = JSON.parse(text) as Record<"buffers" | "images", { uri?: string }[] | undefined>;
    for (const { uri } of [...(json.buffers ?? []), ...(json.images ?? [])]) {
      if (uri && !HERE.test(uri)) find(uri);
    }
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
    return (await loader.parseAsync(text, "")).scene;
  }
  const loader = new OBJLoader(manager);
  const libraries = lines(text)
    .filter((line) => /^mtllib\s/.test(line))
    .map((line) => line.slice("mtllib".length).trim());
  if (libraries.length > 0) {
    const sources = await Promise.all(libraries.map((name) => find(name).text()));
    const source = sources.join("\n");
    // A picture is the last word of its line, after any options.
    for (const line of lines(source)) {
      if (/^(map_\w+|bump|disp)\s/i.test(line)) find(line.split(/\s+/).pop()!);
    }
    const materials = new MTLLoader(manager).parse(source, "");
    materials.preload();
    loader.setMaterials(materials);
  }
  return standardMaterials(loader.parse(text));
}

/** GLB keeps standard materials; an .obj comes with older ones. Colour and picture carry over. */
function standardMaterials(model: Object3D): Object3D {
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const convert = (old: Material) => {
      const { color, map, normalMap } = old as MeshStandardMaterial;
      return new MeshStandardMaterial({
        name: old.name,
        color,
        map,
        normalMap,
        opacity: old.opacity,
        transparent: old.transparent,
        roughness: 0.8,
        metalness: 0,
      });
    };
    const material = object.material as Material | Material[];
    object.material = Array.isArray(material) ? material.map(convert) : convert(material);
  });
  return model;
}

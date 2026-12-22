/** Formats the studio turns into GLB before the upload. */
const OTHER_MODEL = /\.(gltf|obj|usdz)$/i;
/** Files that a .gltf or an .obj names: its geometry, materials and pictures. */
const COMPANION = /\.(bin|mtl|png|jpe?g|webp)$/i;

/** What a file input offers for a model, besides the pictures a model may name. */
export const MODEL_ACCEPT = ".glb,.gltf,.bin,.obj,.mtl,.usdz,model/gltf-binary";

/**
 * The files to upload for the ones chosen or dropped together: a .gltf, .obj or .usdz becomes one
 * GLB, along with the files it names, and the rest stay as they are. Rejects with words for a person.
 */
export async function uploadable(files: File[]): Promise<File[]> {
  const model = files.find((file) => OTHER_MODEL.test(file.name));
  if (!model) return files;
  // A .usdz carries its pictures inside, so a picture beside it is a file of its own.
  const self = /\.usdz$/i.test(model.name);
  const parts = files.filter(
    (file) => OTHER_MODEL.test(file.name) || (!self && COMPANION.test(file.name)),
  );
  // Loaded on demand: the converters are not part of the editor until they are needed.
  const { toGlb } = await import("@site-builder/three-kit/to-glb");
  return [await toGlb(parts), ...files.filter((file) => !parts.includes(file))];
}

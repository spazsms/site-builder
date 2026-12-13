import { writeFile } from "node:fs/promises";
import { optimiseModel } from "@site-builder/asset-pipeline";
import { MODELS, type ModelName } from "./models.ts";

const name = process.argv[2] as ModelName;
const target = process.argv[3];
if (!(name in MODELS) || !target) {
  throw new Error(
    `Usage: node scripts/build-model.ts <${Object.keys(MODELS).join("|")}> <output.glb>`,
  );
}
// Templates ship the pipeline's copy, so it is what visitors load. Copy the two sizes into the
// template's asset (`originalBytes` and `bytes`).
const original = await MODELS[name].build();
const { bytes, stats } = await optimiseModel(new Uint8Array(original));
await writeFile(target, bytes);
console.warn(`Wrote ${target}: ${stats.originalBytes} bytes as built, ${stats.bytes} optimised`);

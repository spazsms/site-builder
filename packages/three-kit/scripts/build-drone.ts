import { writeFile } from "node:fs/promises";
import { optimiseModel } from "@site-builder/asset-pipeline";
import { buildDrone } from "./drone.ts";

const target = process.argv[2];
if (!target) throw new Error("Usage: node scripts/build-drone.ts <output.glb>");
// The demo ships the pipeline's copy, so it is what visitors load. Copy the two sizes into
// templates/demo.json (`originalBytes` and `bytes`).
const original = await buildDrone();
const { bytes, stats } = await optimiseModel(new Uint8Array(original));
await writeFile(target, bytes);
console.warn(`Wrote ${target}: ${stats.originalBytes} bytes as built, ${stats.bytes} optimised`);

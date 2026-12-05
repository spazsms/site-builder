import { writeFile } from "node:fs/promises";
import { buildDrone } from "./drone.ts";

const target = process.argv[2];
if (!target) throw new Error("Usage: node scripts/build-drone.ts <output.glb>");
const bytes = await buildDrone();
await writeFile(target, bytes);
console.warn(`Wrote ${target}: ${bytes.byteLength} bytes`);

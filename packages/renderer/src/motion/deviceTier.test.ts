import { expect, it } from "vitest";
import { deviceTier } from "./deviceTier";

it.each([
  ["no WebGL", { webgl: false, memory: 16 }, "static"],
  ["data saver", { webgl: true, saveData: true }, "static"],
  ["little memory", { webgl: true, memory: 4, cores: 8 }, "light"],
  ["few cores", { webgl: true, memory: 8, cores: 4 }, "light"],
  ["a capable device", { webgl: true, memory: 8, cores: 8 }, "full"],
  ["a browser that reports nothing else", { webgl: true }, "full"],
] as const)("rates %s as %s", (_name, signals, tier) => {
  expect(deviceTier(signals)).toBe(tier);
});

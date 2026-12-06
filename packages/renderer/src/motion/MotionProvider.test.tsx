// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keyframes } from "../scroll";
import { MotionProvider, useMotionLevel, type MotionLevel } from "./MotionProvider";

const lenis = vi.hoisted(() => ({ created: vi.fn(), destroyed: vi.fn() }));
vi.mock("lenis", () => ({
  default: class {
    constructor(options: unknown) {
      lenis.created(options);
    }
    destroy = lenis.destroyed;
  },
}));

const frames = [{ pose: { az: 0 } }, { pose: { az: 100 } }];

function Scene() {
  const level = useMotionLevel();
  const { pose } = keyframes(0.4, frames, { snap: level === "off" });
  return <p>{`${level} ${pose.az > 0 && pose.az < 100 ? "between" : pose.az}`}</p>;
}

function show(level: MotionLevel, reduced = false, forceReduced = false) {
  vi.stubGlobal("matchMedia", () => ({
    matches: reduced,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  return render(
    <MotionProvider level={level} forceReduced={forceReduced}>
      <Scene />
    </MotionProvider>,
  );
}

describe("MotionProvider", () => {
  beforeEach(() => {
    lenis.created.mockClear();
    lenis.destroyed.mockClear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("snaps to the nearest keyframe and skips smooth scrolling under reduced motion", async () => {
    show("full", true);
    expect(screen.getByText("off 0")).toBeTruthy();
    await vi.dynamicImportSettled();
    expect(lenis.created).not.toHaveBeenCalled();
  });

  it("treats forceReduced like the visitor's reduced-motion setting", async () => {
    show("full", false, true);
    expect(screen.getByText("off 0")).toBeTruthy();
    await vi.dynamicImportSettled();
    expect(lenis.created).not.toHaveBeenCalled();
  });

  it("runs smooth scrolling at the full level and destroys it on unmount", async () => {
    const view = show("full");
    expect(screen.getByText("full between")).toBeTruthy();
    await vi.waitFor(() => expect(lenis.created).toHaveBeenCalledWith({ autoRaf: true }));
    view.unmount();
    expect(lenis.destroyed).toHaveBeenCalledOnce();
  });

  it.each(["subtle", "off"] as const)("keeps native scrolling at the %s level", async (level) => {
    show(level);
    await vi.dynamicImportSettled();
    expect(lenis.created).not.toHaveBeenCalled();
  });
});

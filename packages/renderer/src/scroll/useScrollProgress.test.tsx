// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { useRef, type RefObject } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useScrollProgress } from "./useScrollProgress";

let top = 0;
const rendered = vi.fn<(progress: RefObject<number>) => void>();

function Track({ onProgress }: { onProgress: (value: number) => void }) {
  const track = useRef<HTMLDivElement>(null);
  rendered(useScrollProgress(track, onProgress));
  return <div ref={track} />;
}

beforeEach(() => {
  top = 0;
  rendered.mockClear();
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  vi.stubGlobal("innerHeight", 1000);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top, height: 3000 }) as DOMRect,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("follows scrolling once per frame without re-rendering", () => {
  const onProgress = vi.fn();
  render(<Track onProgress={onProgress} />);
  expect(onProgress).toHaveBeenLastCalledWith(0);

  top = -1000;
  act(() => {
    window.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("scroll"));
    vi.advanceTimersToNextFrame();
  });

  expect(rendered.mock.calls[0]![0].current).toBe(0.5);
  expect(onProgress).toHaveBeenCalledTimes(2);
  expect(rendered).toHaveBeenCalledOnce();
});

it("stops listening when unmounted", () => {
  const onProgress = vi.fn();
  render(<Track onProgress={onProgress} />).unmount();
  top = -2000;
  window.dispatchEvent(new Event("scroll"));
  vi.advanceTimersToNextFrame();
  expect(onProgress).toHaveBeenCalledTimes(1);
});

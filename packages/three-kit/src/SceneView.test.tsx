// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SceneView } from "./SceneView.tsx";
import { createSceneStore, sceneStore } from "./sceneStore.ts";

// jsdom has no WebGL: the canvas is stubbed so the number of them can be counted.
vi.mock("@react-three/fiber", () => ({
  Canvas: ({ frameloop }: { frameloop: string }) => <div data-testid="canvas">{frameloop}</div>,
}));
vi.mock("@react-three/drei", () => {
  const View = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  View.Port = () => null;
  return { View };
});

const observers: ((visible: boolean) => void)[] = [];

beforeEach(() => {
  observers.length = 0;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        observers.push((isIntersecting) => callback([{ isIntersecting }]));
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Views({ count, onError }: { count: number; onError?: () => void }) {
  return Array.from({ length: count }, (_, i) => (
    <SceneView key={i} onError={onError}>
      scene
    </SceneView>
  ));
}

it("shares one canvas between views, running only while one is near the screen", () => {
  const view = render(<Views count={3} />);
  expect(screen.getAllByTestId("canvas")).toHaveLength(1);
  expect(screen.getByTestId("canvas").textContent).toBe("never");
  act(() => observers[2]!(true));
  expect(screen.getByTestId("canvas").textContent).toBe("always");
  view.rerender(<Views count={1} />);
  expect(screen.getAllByTestId("canvas")).toHaveLength(1);
  view.unmount();
  expect(screen.queryByTestId("canvas")).toBeNull();
  expect(sceneStore.snapshot().host).toBeUndefined();
});

it("hands the canvas to the next view when its host goes", () => {
  const store = createSceneStore();
  const leave = store.register("a");
  store.register("b");
  expect(store.snapshot().host).toBe("a");
  leave();
  expect(store.snapshot().host).toBe("b");
});

// Last: a failure lasts for the whole visit.
it("tells every view when WebGL fails and removes the canvas", () => {
  const onError = vi.fn();
  render(<Views count={2} onError={onError} />);
  act(() => sceneStore.fail());
  expect(onError).toHaveBeenCalledTimes(2);
  expect(screen.queryByTestId("canvas")).toBeNull();
});

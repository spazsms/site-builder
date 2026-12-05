export interface SceneSnapshot {
  /** The view that renders the one shared canvas. */
  host: string | undefined;
  /** Whether any view is on or near the screen. */
  active: boolean;
  /** WebGL broke: every view should fall back. */
  failed: boolean;
}

/** Tracks the mounted views, so that however many there are they share one WebGL context. */
export function createSceneStore() {
  const views = new Map<string, boolean>();
  const listeners = new Set<() => void>();
  let failed = false;
  let snapshot: SceneSnapshot = { host: undefined, active: false, failed };

  const publish = () => {
    const next = {
      host: views.keys().next().value,
      active: [...views.values()].includes(true),
      failed,
    };
    if (
      next.host === snapshot.host &&
      next.active === snapshot.active &&
      next.failed === snapshot.failed
    )
      return;
    snapshot = next;
    for (const listener of listeners) listener();
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    snapshot: (): SceneSnapshot => snapshot,
    register(id: string) {
      views.set(id, false);
      publish();
      return () => {
        views.delete(id);
        publish();
      };
    },
    setVisible(id: string, visible: boolean) {
      if (!views.has(id)) return;
      views.set(id, visible);
      publish();
    },
    fail() {
      failed = true;
      publish();
    },
  };
}

export const sceneStore = createSceneStore();

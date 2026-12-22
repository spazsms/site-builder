/**
 * What a slider and the object it drives share, by the object's item id: how far along it is, from
 * 0 to 1, and whether the object is running. Kept out of React state, so dragging a slider draws
 * only the object and the slider again, not the page.
 */
const values = new Map<string, number>();
const running = new Set<string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export const objectStore = {
  value: (id: string, unset = 0) => values.get(id) ?? unset,
  set: (id: string, value: number) => {
    values.set(id, value);
    changed();
  },
  running: (id: string) => running.has(id),
  run: (id: string): (() => void) => {
    running.add(id);
    changed();
    return () => {
      running.delete(id);
      changed();
    };
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

/** Where the pieces of an object are kept, apart from its slider's value under its item id. */
export const objectKeys = {
  /** The turn of an object whose slider takes it apart. */
  yaw: (id: string) => `${id}:yaw`,
  parts: (id: string) => `${id}:parts`,
  swatch: (id: string) => `${id}:swatch`,
};

/** How far apart the parts are before anyone touches the slider, as the design draws them. */
export const PARTS_AT_FIRST = 0.7;

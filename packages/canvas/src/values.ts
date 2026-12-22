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
  value: (id: string) => values.get(id) ?? 0,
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

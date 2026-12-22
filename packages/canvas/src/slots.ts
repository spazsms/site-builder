/** A browser allows only a few live WebGL contexts, and each costs memory. */
export const MAX_CANVASES = 4;

/**
 * Who may run a 3D canvas: the first `MAX_CANVASES` in line. An object joins while it is near the
 * screen and leaves when it is not; the ones behind show their still picture until then.
 */
export function createSlots() {
  let line: string[] = [];
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((listener) => listener());
  return {
    /** `first` goes to the head of the line: an object in an open modal is what is being looked at. */
    join: (id: string, first = false): (() => void) => {
      line = first ? [id, ...line] : [...line, id];
      changed();
      return () => {
        line = line.filter((other) => other !== id);
        changed();
      };
    },
    has: (id: string) => {
      const place = line.indexOf(id);
      return place !== -1 && place < MAX_CANVASES;
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

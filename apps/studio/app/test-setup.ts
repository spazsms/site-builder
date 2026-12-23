import { vi } from "vitest";

// The editor runs Lenis, whose resize timer outlives destroy(): it would fire once a test file's
// window is gone, and fail the run.
vi.mock("lenis", () => ({
  default: class {
    destroy() {}
  },
}));

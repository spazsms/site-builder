const MAX_WIDTH = 1280;

/** The part of the shared canvas under `area`, in canvas pixels, kept inside the canvas. */
export function cropOf(
  area: { left: number; top: number; width: number; height: number },
  canvas: { width: number; height: number },
  viewport: { width: number; height: number },
) {
  const scaleX = canvas.width / viewport.width;
  const scaleY = canvas.height / viewport.height;
  const left = Math.max(0, area.left * scaleX);
  const top = Math.max(0, area.top * scaleY);
  const right = Math.min(canvas.width, (area.left + area.width) * scaleX);
  const bottom = Math.min(canvas.height, (area.top + area.height) * scaleY);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** How long to keep trying before giving up; the studio waits longer (10 s) for the answer. */
const RETRY_MS = 2500;

/** A copy of the part of `canvas` under `area`, or null when that part is too small to draw. */
function copyOf(area: Element, canvas: HTMLCanvasElement) {
  const crop = cropOf(area.getBoundingClientRect(), canvas, {
    width: window.innerWidth,
    height: window.innerHeight,
  });
  if (crop.width < 8 || crop.height < 8) return null;
  const scale = Math.min(1, MAX_WIDTH / crop.width);
  const copy = document.createElement("canvas");
  copy.width = Math.round(crop.width * scale);
  copy.height = Math.round(crop.height * scale);
  const context = copy.getContext("2d");
  if (!context) return null;
  context.drawImage(canvas, crop.x, crop.y, crop.width, crop.height, 0, 0, copy.width, copy.height);
  return copy;
}

/**
 * A WebP of one 3D view as it is drawn now, or null when it stays off screen or WebGL is not
 * drawing. The shared canvas keeps no frame between renders, so each copy is made in the first
 * animation frame after the scene's own render, where the frame is still there. The caller's
 * request arrives outside a frame, so this callback runs after the one the scene already scheduled.
 * The view, the canvas or the scroll position can be mid-change when the request lands (a slow
 * runner, a scroll still settling), so a failed copy is tried again on later frames.
 */
export function capturePoster(find: () => Element | null): Promise<Blob | null> {
  const deadline = performance.now() + RETRY_MS;
  return new Promise((resolve) => {
    const attempt = () =>
      requestAnimationFrame(() => {
        const area = find();
        const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-engine]");
        const copy = area && canvas ? copyOf(area, canvas) : null;
        const retry = () => (performance.now() < deadline ? attempt() : resolve(null));
        if (!copy) return retry();
        copy.toBlob((blob) => (blob ? resolve(blob) : retry()), "image/webp", 0.85);
      });
    attempt();
  });
}

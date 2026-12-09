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

/**
 * A WebP of one 3D view as it is drawn now, or null when it is off screen or WebGL is not drawing.
 * The shared canvas keeps no frame between renders, so the copy is made in the first animation
 * frame after the scene's own render, where the frame is still there. The caller's request arrives
 * outside a frame, so this callback runs after the one the scene already scheduled.
 */
export function capturePoster(areaElement: Element | null): Promise<Blob | null> {
  const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-engine]");
  if (!areaElement || !canvas) return Promise.resolve(null);
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      const crop = cropOf(areaElement.getBoundingClientRect(), canvas, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      if (crop.width < 8 || crop.height < 8) return resolve(null);
      const scale = Math.min(1, MAX_WIDTH / crop.width);
      const copy = document.createElement("canvas");
      copy.width = Math.round(crop.width * scale);
      copy.height = Math.round(crop.height * scale);
      const context = copy.getContext("2d");
      if (!context) return resolve(null);
      context.drawImage(
        canvas,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        copy.width,
        copy.height,
      );
      copy.toBlob((blob) => resolve(blob), "image/webp", 0.85);
    });
  });
}

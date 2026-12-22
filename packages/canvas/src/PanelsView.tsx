import { useMotionLevel } from "@site-builder/renderer";
import type { Item, Panel } from "@site-builder/schema";
import { useEffect, useRef, type CSSProperties, type PointerEvent } from "react";
import { useMedia } from "./media";

type PanelsItem = Extract<Item, { type: "track" | "stack" }>;

const NAME = { track: "Gallery, scrolls sideways", stack: "Cards that stack as you scroll" };

function PanelView({ panel, index }: { panel: Panel; index: number }) {
  const picture = useMedia(panel.assetId, ["image", "gif"]);
  return (
    <li
      className="cv-panel"
      style={{ "--bg": panel.bg, "--fg": panel.fg, "--n": index } as CSSProperties}
    >
      <h3 className="cv-panel-heading">{panel.heading}</h3>
      {panel.text && <p className="cv-panel-text">{panel.text}</p>}
      {picture && <img className="cv-panel-image" src={picture.url} alt="" loading="lazy" />}
    </li>
  );
}

/**
 * A sideways gallery or a stack of cards, in a box that scrolls: by touch, the wheel, the arrow
 * keys and, for the gallery, a drag. With motion off (or a visitor who asks for less, which
 * `canvas.css` also sees before the script runs) both are plain lists: nothing snaps or sticks.
 */
export function PanelsView({ item }: { item: PanelsItem }) {
  const moving = useMotionLevel() !== "off";
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number } | null>(null);
  const sideways = item.type === "track" && moving;

  // A wheel that only goes up and down moves the gallery sideways, until it is at an end.
  useEffect(() => {
    const element = box.current;
    if (!element || !sideways) return;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const end = element.scrollWidth - element.clientWidth;
      const at = element.scrollLeft;
      if (event.deltaY > 0 ? at >= end - 1 : at <= 0) return;
      event.preventDefault();
      element.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [sideways]);

  if (item.panels.length === 0) return null;

  const end = () => {
    drag.current = null;
    box.current?.removeAttribute("data-drag");
  };
  const dragging = {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      // A finger already scrolls it.
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.setAttribute("data-drag", "");
      drag.current = { x: event.clientX, from: event.currentTarget.scrollLeft };
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (drag.current) {
        event.currentTarget.scrollLeft = drag.current.from - (event.clientX - drag.current.x);
      }
    },
    onPointerUp: end,
    onPointerCancel: end,
  };

  return (
    <div
      ref={box}
      className={item.type === "track" ? "cv-track" : "cv-stack"}
      role="region"
      aria-label={NAME[item.type]}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the arrow keys scroll it
      tabIndex={0}
      data-motion={moving || undefined}
      // Smooth page scrolling leaves the wheel to this box.
      data-lenis-prevent=""
      {...(sideways && dragging)}
    >
      <ul>
        {item.panels.map((panel, index) => (
          <PanelView key={panel.id} panel={panel} index={index} />
        ))}
      </ul>
    </div>
  );
}

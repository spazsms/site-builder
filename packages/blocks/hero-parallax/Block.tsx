import {
  useMediaQuery,
  useMotionLevel,
  useScrollProgress,
  type BlockProps,
} from "@site-builder/renderer";
import { useEffect, useRef } from "react";
import { Fallback } from "./fallback";
import { Scene } from "./scene";
import type { Props } from "./schema";

function Moving({ id, props, amount }: BlockProps<Props> & { amount: number }) {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const finePointer = useMediaQuery("(pointer: fine)");
  const followsPointer = amount === 1 && finePointer;

  // Offsets go straight to CSS variables, so moving never re-renders.
  useScrollProgress(track, (progress) => stage.current?.style.setProperty("--p", `${progress}`));

  useEffect(() => {
    const element = stage.current;
    if (!element || !followsPointer) return;
    const move = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      element.style.setProperty("--mx", `${(event.clientX - box.left) / box.width - 0.5}`);
      element.style.setProperty("--my", `${(event.clientY - box.top) / box.height - 0.5}`);
    };
    element.addEventListener("pointermove", move);
    return () => {
      element.removeEventListener("pointermove", move);
      element.style.removeProperty("--mx");
      element.style.removeProperty("--my");
    };
  }, [followsPointer]);

  // `motion-safe:` keeps the track short for reduced-motion visitors before scripts run.
  return (
    <section ref={track} id={id} data-section-id={id} className="motion-safe:h-[160svh]">
      <div
        ref={stage}
        className="relative flex min-h-svh items-center overflow-hidden motion-safe:sticky motion-safe:top-0"
      >
        <div className="w-full">
          <Scene props={props} amount={amount} />
        </div>
      </div>
    </section>
  );
}

export function Block({ id, props }: BlockProps<Props>) {
  const level = useMotionLevel();
  if (level === "off") return <Fallback id={id} props={props} />;
  return <Moving id={id} props={props} amount={level === "full" ? 1 : 0.5} />;
}

import { useMotionLevel, type BlockProps } from "@site-builder/renderer";
import { Button } from "@site-builder/ui/components/button";
import { useState, useSyncExternalStore } from "react";
import { Fallback } from "./fallback";
import type { Props } from "./schema";

const never = () => () => {};

export function Block({ id, props }: BlockProps<Props>) {
  const level = useMotionLevel();
  const [paused, setPaused] = useState(false);
  // The strip moves only once scripts run, so it never moves without a way to pause it.
  const mounted = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  if (!mounted || level !== "full" || props.items.length === 0) {
    return <Fallback id={id} props={props} />;
  }

  const list = (hidden: boolean) => (
    <ul
      aria-hidden={hidden || undefined}
      className="flex min-w-[100vw] shrink-0 justify-around gap-10 pr-10 font-heading text-2xl whitespace-nowrap"
    >
      {props.items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );

  return (
    <section id={id} data-section-id={id} aria-label={props.label} className="border-y py-6">
      <div className="sb-marquee overflow-hidden" data-paused={paused}>
        <div className="sb-marquee-track flex w-max">
          {list(false)}
          {list(true)}
        </div>
      </div>
      <div className="mt-3 text-center">
        <Button
          variant="ghost"
          size="sm"
          aria-label={`${paused ? "Play" : "Pause"} scrolling text`}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? "Play" : "Pause"}
        </Button>
      </div>
    </section>
  );
}

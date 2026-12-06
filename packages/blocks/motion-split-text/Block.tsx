import { useMotionLevel, type BlockProps } from "@site-builder/renderer";
import { Fragment, useRef } from "react";
import { useReveal } from "../use-reveal";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  const level = useMotionLevel();
  const heading = useRef<HTMLHeadingElement>(null);

  useReveal(heading, level, props.text ?? "", (element) => {
    const words = [...element.querySelectorAll<HTMLElement>("[data-word]")];
    for (const word of words) word.style.opacity = "0";
    return {
      play({ animate, stagger }) {
        const rise = level === "full" ? { y: [24, 0] } : {};
        const animation = animate(words, { opacity: [0, 1], ...rise }, { delay: stagger(0.06) });
        return () => animation.stop();
      },
      restore() {
        for (const word of words) word.removeAttribute("style");
      },
    };
  });

  if (!props.text) return <section id={id} data-section-id={id} />;
  return (
    <section
      id={id}
      data-section-id={id}
      aria-labelledby={`${id}-heading`}
      className="mx-auto max-w-4xl px-6 py-24"
    >
      <h2
        ref={heading}
        id={`${id}-heading`}
        className="text-center font-heading text-3xl font-bold text-balance sm:text-5xl"
      >
        {/* Screen readers get the sentence whole, not one word at a time. */}
        <span className="sr-only">{props.text}</span>
        <span aria-hidden="true">
          {props.text.split(/\s+/).map((word, index) => (
            <Fragment key={`${props.text}-${index}`}>
              <span data-word className="inline-block">
                {word}
              </span>{" "}
            </Fragment>
          ))}
        </span>
      </h2>
    </section>
  );
}

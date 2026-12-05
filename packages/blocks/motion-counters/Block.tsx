import { useMotionLevel, type BlockProps } from "@site-builder/renderer";
import { useRef } from "react";
import { Section } from "../section";
import { useReveal } from "../use-reveal";
import type { Props } from "./schema";

// A fixed locale, so the prerendered text and the browser's agree.
const format = new Intl.NumberFormat("en-US");

export function Block({ id, props }: BlockProps<Props>) {
  const level = useMotionLevel();
  const list = useRef<HTMLDListElement>(null);

  useReveal(list, level, JSON.stringify(props.items), (element) => {
    const counters = [...element.querySelectorAll<HTMLElement>("[data-count]")].map((node) => ({
      node,
      // Writing to React's own text node keeps later updates working.
      text: node.firstChild!,
      value: Number(node.dataset.count),
    }));
    const show = (text: ChildNode, value: number) => {
      text.nodeValue = format.format(Math.round(value));
    };
    for (const { node, text } of counters) {
      if (level === "full") show(text, 0);
      else node.style.opacity = "0";
    }
    return {
      play({ animate }) {
        const animations = counters.map(({ node, text, value }) =>
          level === "full"
            ? animate(0, value, { duration: 1.2, onUpdate: (current) => show(text, current) })
            : animate(node, { opacity: [0, 1] }),
        );
        return () => animations.forEach((animation) => animation.stop());
      },
      restore() {
        for (const { node, text, value } of counters) {
          show(text, value);
          node.removeAttribute("style");
        }
      },
    };
  });

  return (
    <Section id={id} heading={props.heading}>
      {props.items.length > 0 && (
        <dl ref={list} className="mt-10 grid gap-8 text-center sm:grid-cols-3">
          {props.items.map((item, index) => {
            const value = format.format(item.value);
            return (
              <div key={index} className="flex flex-col-reverse gap-2">
                <dt className="text-sm text-muted-foreground">{item.label}</dt>
                <dd className="font-heading text-5xl font-bold tabular-nums">
                  <span className="sr-only">{`${item.prefix}${value}${item.suffix}`}</span>
                  <span aria-hidden="true">
                    {item.prefix}
                    <span key={item.value} data-count={item.value}>
                      {value}
                    </span>
                    {item.suffix}
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {props.note && <p className="mt-6 text-sm text-muted-foreground">{props.note}</p>}
    </Section>
  );
}

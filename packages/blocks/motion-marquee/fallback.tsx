import type { BlockProps } from "@site-builder/renderer";
import type { Props } from "./schema";

/** The items as a still, wrapped list. */
export function Fallback({ id, props }: BlockProps<Props>) {
  return (
    <section id={id} data-section-id={id} aria-label={props.label} className="border-y py-6">
      <ul className="flex flex-wrap justify-center gap-x-10 gap-y-2 px-6 font-heading text-2xl">
        {props.items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

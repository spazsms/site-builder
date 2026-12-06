import type { BlockProps } from "@site-builder/renderer";
import { Actions } from "../actions";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  return (
    <section id={id} data-section-id={id} className="mx-auto max-w-4xl px-6 py-24 text-center">
      {props.eyebrow && <p className="text-sm font-medium text-primary">{props.eyebrow}</p>}
      {props.title && (
        <h1 className="mt-3 font-heading text-4xl font-bold text-balance sm:text-6xl">
          {props.title}
        </h1>
      )}
      {props.body && (
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">{props.body}</p>
      )}
      <Actions actions={props.actions} className="mt-8 justify-center" />
    </section>
  );
}

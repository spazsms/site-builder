import type { BlockProps } from "@site-builder/renderer";
import { Section } from "../section";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  return (
    <Section id={id} heading={props.heading} intro={props.intro}>
      {props.items.length > 0 && (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {props.items.map((item, index) => (
            <li key={index} className="rounded-xl border p-6">
              <h3 className="font-heading text-lg font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

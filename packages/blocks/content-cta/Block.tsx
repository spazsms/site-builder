import type { BlockProps } from "@site-builder/renderer";
import { Actions } from "../actions";
import { Section } from "../section";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  return (
    <Section id={id} heading={props.heading} intro={props.body}>
      <Actions actions={props.actions} className="mt-8" />
    </Section>
  );
}

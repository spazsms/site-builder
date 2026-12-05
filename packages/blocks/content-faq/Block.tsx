import type { BlockProps } from "@site-builder/renderer";
import { Section } from "../section";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  return (
    <Section id={id} heading={props.heading} intro={props.intro}>
      {props.items.length > 0 && (
        <div className="mt-10 max-w-3xl border-t">
          {/* Native disclosure: keyboard and screen reader support with no script. */}
          {props.items.map((item, index) => (
            <details key={index} className="border-b">
              <summary className="cursor-pointer rounded-sm py-4 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                {item.question}
              </summary>
              <p className="pb-4 text-muted-foreground">{item.answer}</p>
            </details>
          ))}
        </div>
      )}
    </Section>
  );
}

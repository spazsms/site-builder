import type { BlockProps } from "@site-builder/renderer";
import { Section } from "../section";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  return (
    <Section id={id} heading={props.heading} intro={props.intro}>
      {props.rows.length > 0 && (
        <table
          aria-labelledby={props.heading ? `${id}-heading` : undefined}
          className="mt-10 w-full max-w-3xl border-collapse text-left"
        >
          <tbody>
            {props.rows.map((row, index) => (
              <tr key={index} className="border-b">
                <th scope="row" className="py-3 pr-6 font-medium">
                  {row.label}
                </th>
                <td className="py-3 text-muted-foreground">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {props.note && <p className="mt-4 text-sm text-muted-foreground">{props.note}</p>}
    </Section>
  );
}

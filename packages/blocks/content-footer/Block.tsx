import type { BlockProps } from "@site-builder/renderer";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  return (
    <footer id={id} data-section-id={id} className="border-t">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-6 py-8 text-sm text-muted-foreground">
        {props.text && <p>{props.text}</p>}
        {props.links.length > 0 && (
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6">
              {props.links.map((item, index) => (
                <li key={index}>
                  <a
                    href={item.href}
                    className="inline-block rounded-sm py-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </footer>
  );
}

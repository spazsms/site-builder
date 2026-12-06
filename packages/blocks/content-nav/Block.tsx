import type { BlockProps } from "@site-builder/renderer";
import type { Props } from "./schema";

const link =
  "inline-block rounded-sm py-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function Block({ id, props }: BlockProps<Props>) {
  return (
    <header id={id} data-section-id={id} className="border-b">
      <a
        href="#main-content"
        className="sr-only rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to main content
      </a>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-6 py-3">
        {props.brand && (
          <a href="/" className={`${link} font-heading text-lg font-semibold`}>
            {props.brand}
          </a>
        )}
        {props.links.length > 0 && (
          <nav aria-label="Main">
            <ul className="flex flex-wrap gap-x-6">
              {props.links.map((item, index) => (
                <li key={index}>
                  <a href={item.href} className={link}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </header>
  );
}

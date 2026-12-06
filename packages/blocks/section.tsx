import type { ReactNode } from "react";

/** The shared frame of a content section: a labelled region with an optional h2 and intro. */
export function Section({
  id,
  heading,
  intro,
  children,
}: {
  id: string;
  heading?: string;
  intro?: string;
  children?: ReactNode;
}) {
  const headingId = heading ? `${id}-heading` : undefined;
  return (
    <section
      id={id}
      data-section-id={id}
      aria-labelledby={headingId}
      className="mx-auto max-w-6xl px-6 py-16"
    >
      {heading && (
        <h2 id={headingId} className="font-heading text-3xl font-semibold">
          {heading}
        </h2>
      )}
      {intro && <p className="mt-3 max-w-2xl text-muted-foreground">{intro}</p>}
      {children}
    </section>
  );
}

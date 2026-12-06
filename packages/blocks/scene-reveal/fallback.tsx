import { useAsset, type BlockProps } from "@site-builder/renderer";
import type { Props } from "./schema";

/** The poster and every section as a readable list: no WebGL, no motion, no script needed. */
export function Fallback({ id, props }: BlockProps<Props>) {
  const asset = useAsset(props.model?.assetId ?? "");
  const poster = props.fallbacks.poster ? asset?.poster : undefined;
  return (
    <section
      id={id}
      data-section-id={id}
      aria-label="Product reveal"
      className="mx-auto max-w-6xl px-6 py-16"
    >
      {poster && <img src={poster} alt="" loading="lazy" className="mx-auto w-full max-w-3xl" />}
      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {props.sections.map((section, index) => (
          <li key={index} className="rounded-xl border p-6">
            {section.eyebrow && (
              <p className="text-sm font-medium text-primary">{section.eyebrow}</p>
            )}
            <h2 className="mt-2 font-heading text-3xl font-semibold">{section.heading}</h2>
            {section.body && <p className="mt-3 text-muted-foreground">{section.body}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

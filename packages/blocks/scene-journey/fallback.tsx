import { useAsset, type BlockProps } from "@site-builder/renderer";
import { Card } from "../scene-shared";
import type { Props } from "./schema";

/** The poster and every milestone as a readable list: no WebGL, no motion, no script needed. */
export function Fallback({ id, props }: BlockProps<Props>) {
  const asset = useAsset(props.model?.assetId ?? "");
  const poster = props.fallbacks.poster ? asset?.poster : undefined;
  return (
    <section
      id={id}
      data-section-id={id}
      aria-label="Product journey"
      className="mx-auto max-w-6xl px-6 py-16"
    >
      {poster && <img src={poster} alt="" loading="lazy" className="mx-auto w-full max-w-3xl" />}
      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {props.milestones.map((milestone, index) => (
          <li key={index} className="rounded-xl border p-6">
            <Card station={milestone} />
          </li>
        ))}
      </ol>
    </section>
  );
}

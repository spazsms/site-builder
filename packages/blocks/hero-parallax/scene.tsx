import { useAsset } from "@site-builder/renderer";
import { Actions } from "../actions";
import type { Props } from "./schema";

function Layer({ assetId, depth, amount }: { assetId: string; depth: number; amount: number }) {
  const asset = useAsset(assetId);
  if (asset?.kind !== "image") return null;
  const drift = depth * 40 * amount;
  const rise = depth * 200 * amount;
  const x = `calc(var(--mx, 0) * ${drift}px)`;
  const y = `calc(var(--p, 0) * ${-rise}px + var(--my, 0) * ${drift}px)`;
  return (
    <img
      src={asset.url}
      alt=""
      data-layer={assetId}
      className="pointer-events-none absolute top-0 left-0 w-full object-cover object-bottom"
      // Taller by the distance it rises, so its bottom edge never comes into view.
      style={{
        height: `calc(100% + ${rise}px)`,
        transform: amount ? `translate3d(${x}, ${y}, 0) scale(1.08)` : undefined,
      }}
    />
  );
}

/** The layers and the copy over them. `amount` scales the movement; 0 holds everything still. */
export function Scene({ props, amount }: { props: Props; amount: number }) {
  return (
    <>
      {props.layers.map((layer, index) => (
        <Layer key={index} {...layer} amount={amount} />
      ))}
      <div className="relative mx-auto max-w-4xl px-6 py-24 text-center">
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
      </div>
    </>
  );
}

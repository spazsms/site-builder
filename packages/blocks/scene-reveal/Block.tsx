import {
  useAsset,
  useDeviceTier,
  useMotionLevel,
  useScrollProgress,
  type BlockProps,
  type DeviceTier,
} from "@site-builder/renderer";
import { Suspense, useCallback, useRef, useState, type ComponentProps } from "react";
import { lazyScene, pixelRatio, STEP, useNear } from "../scene-shared";
import { Fallback } from "./fallback";
import type { Props } from "./schema";

type Scene = typeof import("./scene").RevealScene;

const RevealScene = lazyScene<ComponentProps<Scene>>(() =>
  import("./scene").then((module) => module.RevealScene),
);

const TONES = {
  default: {
    layer: "bg-background text-foreground",
    text: "text-primary",
    body: "text-muted-foreground",
  },
  accent: {
    layer: "bg-primary text-primary-foreground",
    text: "opacity-80",
    body: "opacity-80",
  },
} as const;

function Reveal({
  id,
  props,
  url,
  poster,
  tier,
  snap,
  onError,
}: BlockProps<Props> & {
  url: string;
  poster: string | undefined;
  tier: DeviceTier;
  snap: boolean;
  onError: () => void;
}) {
  const track = useRef<HTMLElement>(null);
  const layers = useRef<HTMLOListElement>(null);
  const [ready, setReady] = useState(false);
  const near = useNear(track);
  const { sections } = props;
  // Each step to the next section runs through a cover pose, unless the camera cuts. Counted here
  // rather than imported, so three.js stays out of the first load.
  const steps = sections.length - 1;
  const moves = snap ? steps : steps * 2;

  // The headline changes halfway through the cover, where the object hides it. Layers are
  // switched on the DOM, so scrolling never re-renders.
  const progress = useScrollProgress(track, (value) => {
    const shown = Math.round(value * steps);
    [...(layers.current?.children ?? [])].forEach((layer, index) => {
      layer.setAttribute("data-active", String(index === shown));
    });
  });

  return (
    <section
      ref={track}
      id={id}
      data-section-id={id}
      aria-label="Product reveal"
      style={{ height: `${(1 + moves * STEP) * 100}svh` }}
    >
      {/* No z-index here: the shared canvas (z-10) must draw over the headlines. */}
      <div className="sticky top-0 h-svh overflow-hidden">
        {/* Every headline stays in the accessibility tree; only its opacity changes. */}
        <ol ref={layers}>
          {sections.map((section, index) => {
            const tone = TONES[section.tone];
            return (
              <li
                key={index}
                data-active={index === 0}
                className={`absolute inset-0 flex flex-col items-center justify-center px-4 text-center opacity-0 data-[active=true]:opacity-100 ${tone.layer} ${
                  snap ? "" : "transition-opacity duration-500"
                }`}
              >
                {section.eyebrow && (
                  <p className={`text-sm font-medium ${tone.text}`}>{section.eyebrow}</p>
                )}
                <h2 className="font-heading text-[clamp(4rem,17vw,14rem)] leading-[0.85] font-bold text-balance uppercase">
                  {section.heading}
                </h2>
                {section.body && (
                  <p className={`absolute inset-x-6 bottom-8 mx-auto max-w-md ${tone.body}`}>
                    {section.body}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        {poster && !ready && (
          <img src={poster} alt="" className="absolute inset-0 m-auto w-full max-w-3xl" />
        )}
        {near && (
          <Suspense>
            <RevealScene
              className="absolute inset-0"
              url={url}
              dpr={pixelRatio(tier)}
              progress={progress}
              sections={sections}
              cover={props.cover}
              hold={props.hold}
              smoothing={props.smoothing}
              snap={snap}
              onReady={() => setReady(true)}
              onError={onError}
            />
          </Suspense>
        )}
      </div>
    </section>
  );
}

export function Block({ id, props }: BlockProps<Props>) {
  const asset = useAsset(props.model?.assetId ?? "");
  const tier = useDeviceTier(id);
  const reduced = useMotionLevel() === "off";
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);

  const still =
    failed ||
    tier === "static" ||
    asset?.kind !== "model" ||
    props.sections.length === 0 ||
    (reduced && !props.fallbacks.reducedMotionCut);
  if (still) return <Fallback id={id} props={props} />;

  return (
    <Reveal
      id={id}
      props={props}
      url={asset.url}
      poster={props.fallbacks.poster ? asset.poster : undefined}
      tier={tier}
      snap={reduced}
      onError={fail}
    />
  );
}

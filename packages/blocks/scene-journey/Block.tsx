import {
  useAsset,
  useDeviceTier,
  useMotionLevel,
  useScrollProgress,
  type BlockProps,
  type DeviceTier,
} from "@site-builder/renderer";
import { Suspense, useCallback, useRef, useState, type ComponentProps } from "react";
import { Card, lazyScene, NEAR, pixelRatio, STEP, useNear } from "../scene-shared";
import { Fallback } from "./fallback";
import type { Props } from "./schema";

type Scene = typeof import("./scene").JourneyScene;

const JourneyScene = lazyScene<ComponentProps<Scene>>(() =>
  import("./scene").then((module) => module.JourneyScene),
);

/** The page's background colour, which the distance in the scene fades to. */
function pageBackground() {
  const colour = getComputedStyle(document.body).backgroundColor;
  return colour && colour !== "rgba(0, 0, 0, 0)" ? colour : undefined;
}

function Tour({
  id,
  props,
  route,
  url,
  poster,
  tier,
  snap,
  onError,
}: BlockProps<Props> & {
  route: NonNullable<Props["route"]>;
  url: string;
  poster: string | undefined;
  tier: DeviceTier;
  snap: boolean;
  onError: () => void;
}) {
  const track = useRef<HTMLElement>(null);
  const cards = useRef<HTMLOListElement>(null);
  const [ready, setReady] = useState(false);
  // Tour only renders in the browser (the still fallback is what gets prerendered).
  const [fog] = useState(pageBackground);
  const near = useNear(track);
  const moves = props.milestones.length - 1;

  // Cards are switched on the DOM, so scrolling never re-renders.
  const progress = useScrollProgress(track, (value) => {
    const position = value * moves;
    const nearest = Math.round(position);
    const shown = snap || Math.abs(position - nearest) < NEAR ? nearest : -1;
    [...(cards.current?.children ?? [])].forEach((card, index) => {
      card.setAttribute("data-active", String(index === shown));
    });
  });

  return (
    <section
      ref={track}
      id={id}
      data-section-id={id}
      aria-label="Product journey"
      style={{ height: `${(1 + moves * STEP) * 100}svh` }}
    >
      {/* Above the shared canvas (z-10), which shows through wherever the stage is clear. */}
      <div className="sticky top-0 z-20 h-svh overflow-hidden">
        {poster && !ready && (
          <img src={poster} alt="" className="absolute inset-0 m-auto w-full max-w-3xl" />
        )}
        {near && (
          <Suspense>
            <JourneyScene
              className="absolute inset-0"
              url={url}
              fog={fog}
              dpr={pixelRatio(tier)}
              progress={progress}
              sectionId={id}
              route={route}
              milestones={props.milestones}
              camera={props.camera}
              hold={props.hold}
              smoothing={props.smoothing}
              snap={snap}
              onReady={() => setReady(true)}
              onError={onError}
            />
          </Suspense>
        )}
        {/* Every card stays in the accessibility tree; only its opacity changes. */}
        <ol ref={cards}>
          {props.milestones.map((milestone, index) => (
            <li
              key={index}
              data-active={index === 0}
              className={`pointer-events-none absolute inset-x-4 bottom-4 rounded-xl border bg-background/85 p-5 opacity-0 backdrop-blur data-[active=true]:pointer-events-auto data-[active=true]:opacity-100 md:inset-x-auto md:top-1/2 md:bottom-auto md:w-96 md:-translate-y-1/2 md:p-6 ${
                milestone.side === "left" ? "md:left-8" : "md:right-8"
              } ${snap ? "" : "transition-opacity duration-500"}`}
            >
              <Card station={milestone} />
            </li>
          ))}
        </ol>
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
  const { route } = props;

  const still =
    failed ||
    tier === "static" ||
    asset?.kind !== "model" ||
    !route ||
    props.milestones.length === 0 ||
    (reduced && !props.fallbacks.reducedMotionCut);
  if (still) return <Fallback id={id} props={props} />;

  return (
    <Tour
      id={id}
      props={props}
      route={route}
      url={asset.url}
      poster={props.fallbacks.poster ? asset.poster : undefined}
      tier={tier}
      snap={reduced}
      onError={fail}
    />
  );
}

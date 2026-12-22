import { useAsset, useDeviceTier, useMotionLevel } from "@site-builder/renderer";
import { SafeUrlSchema, type Item } from "@site-builder/schema";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ComponentType,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { itemAnchor } from "./actions";
import { useMedia } from "./media";
import { createSlots } from "./slots";
import { objectStore } from "./values";

type ObjectItem = Extract<Item, { type: "object" }>;
type ItemScene = typeof import("@site-builder/three-kit/item").ItemScene;

const slots = createSlots();

/** A step of the arrow keys, and how far a drag across the object turns it, in parts of a turn. */
const KEY_STEP = 1 / 24;
const DRAG_TURN = 1;

// Three.js is loaded only when an object comes to run; a failed load leaves the still picture.
const Scene = lazy<ComponentType<ComponentProps<ItemScene>>>(() =>
  import("@site-builder/three-kit/item").then(
    (module) => ({ default: module.ItemScene }),
    () => ({
      default: function LoadFailed({ onError }: ComponentProps<ItemScene>) {
        useEffect(() => onError(), [onError]);
        return null;
      },
    }),
  ),
);

const wrap = (value: number) => ((value % 1) + 1) % 1;

/** True while the element is on the screen or within a few hundred px of it. */
function useOnScreen(element: HTMLElement | null): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(Boolean(entry?.isIntersecting)),
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return near;
}

/**
 * A 3D object that can be turned by a drag, the arrow keys or the slider that points at it. It runs
 * on a canvas of its own, in the flow of the page. Without WebGL or motion, far from the screen or
 * when too many others run, it is its still picture.
 */
export function ObjectView({ item, first }: { item: ObjectItem; first: boolean }) {
  const model = useMedia(item.assetId, ["model"]);
  const still = useMedia(item.posterId, ["image"]);
  // The picture the asset pipeline made, for a model placed before the studio took its own.
  const stored = useAsset(item.assetId ?? "")?.poster;
  const picture = still?.url ?? (SafeUrlSchema.safeParse(stored).success ? stored : undefined);
  const tier = useDeviceTier(itemAnchor(item.id));
  const reduced = useMotionLevel() === "off";
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const near = useOnScreen(element);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  const show = useCallback(() => setReady(true), []);

  const url = model?.url;
  const wants = Boolean(url) && tier !== "static" && !reduced && !failed && near;
  useEffect(() => (wants ? slots.join(item.id, first) : undefined), [wants, item.id, first]);
  const live = useSyncExternalStore(
    slots.subscribe,
    () => wants && slots.has(item.id),
    () => false,
  );
  useEffect(() => {
    if (!live) return;
    const stop = objectStore.run(item.id);
    return () => {
      stop();
      setReady(false);
    };
  }, [live, item.id]);
  const value = useSyncExternalStore(
    objectStore.subscribe,
    () => objectStore.value(item.id),
    () => 0,
  );
  const drag = useRef<{ x: number; from: number } | null>(null);

  if (!model) return null;
  const name = item.label.trim() || "3D object";

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    objectStore.set(item.id, wrap(value + step * KEY_STEP));
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, from: value };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const across = (event.clientX - drag.current.x) / event.currentTarget.offsetWidth;
    objectStore.set(item.id, wrap(drag.current.from + across * DRAG_TURN));
  };
  const onPointerEnd = () => (drag.current = null);

  return (
    <div
      ref={setElement}
      className="cv-object"
      data-live={live || undefined}
      {...(live && {
        role: "slider",
        tabIndex: 0,
        "aria-label": `Turn ${name}`,
        "aria-valuemin": 0,
        "aria-valuemax": 360,
        "aria-valuenow": Math.round(value * 360),
        onKeyDown,
        onPointerDown,
        onPointerMove,
        onPointerUp: onPointerEnd,
        onPointerCancel: onPointerEnd,
      })}
    >
      {!(live && ready) &&
        (picture ? (
          <img
            className="cv-image"
            src={picture}
            // Under the live control the control has the name, so the picture says it only alone.
            alt={live ? "" : name}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="cv-object-name">{name}</span>
        ))}
      {live && url && (
        <div className="cv-object-canvas" aria-hidden="true">
          <Suspense>
            <Scene
              url={url}
              turn={value * Math.PI * 2}
              dpr={tier === "light" ? 1 : [1, 2]}
              onReady={show}
              onError={fail}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}

/** The slider that drives an object. It is there only while its object runs. */
export function SliderView({ item }: { item: Extract<Item, { type: "slider" }> }) {
  const running = useSyncExternalStore(
    objectStore.subscribe,
    () => objectStore.running(item.objectId),
    () => false,
  );
  const value = useSyncExternalStore(
    objectStore.subscribe,
    () => objectStore.value(item.objectId),
    () => 0,
  );
  if (!running) return null;
  return (
    <input
      type="range"
      className="cv-slider"
      min={0}
      max={100}
      value={Math.round(value * 100)}
      aria-label={item.label.trim() || "Turn"}
      onChange={(event) =>
        // The full way round would bring a turning object back to where it was: stop just short.
        objectStore.set(item.objectId, Math.min(0.999, Number(event.target.value) / 100))
      }
    />
  );
}

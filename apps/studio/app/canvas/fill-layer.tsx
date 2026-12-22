import { applyFill, shapeAnchor } from "@site-builder/canvas";
import type { FillRequest } from "@site-builder/contract";
import { useFillShape } from "@site-builder/sdk/react";
import type { Frame, Shape, SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { Textarea } from "@site-builder/ui/components/textarea";
import { cn } from "@site-builder/ui/lib/utils";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { describeError } from "../lib/errors";
import { useEditor } from "../lib/editor-store";
import { SITE_ID } from "../lib/data";
import { frameOf } from "./frames";
import { newItemId } from "./items";
import { onScreen } from "./selection-layer";
import { putShape, uniqueName } from "./shapes";
import type { View } from "./view";

const WIDTH = 372;
const GAP = 18;
const KIND = {
  rect: "rectangle",
  sphere: "sphere",
  free: "free form shape",
  sketch: "sketch",
  loose: "shape",
} as const;
/** What an empty shape offers to be asked, from the design. */
const TRY: Record<Shape["type"], string[]> = {
  rect: ["Headline with a button", "Gallery that scrolls sideways", "Sign-up form"],
  sphere: ["3D product people can spin", "Product coming apart to show its parts"],
  free: ["Colour picker that tints this shape", "Gallery that scrolls sideways"],
  sketch: ["Cards that stack as you scroll", "3D product people can spin"],
  loose: [],
};

function requestFor(doc: SiteDocument, shape: Shape, prompt: string): FillRequest {
  return {
    prompt,
    shape: {
      type: shape.type,
      w: shape.w,
      h: shape.h,
      items: shape.items.map((item) => ({
        type: item.type,
        ...(item.type === "text" && { text: item.text }),
        ...(item.type === "button" && { text: item.label }),
      })),
    },
    theme: doc.theme,
    assets: Object.entries(doc.assets)
      .flatMap(([id, { kind, url }]) =>
        kind === "lottie" ? [] : [{ id, kind, name: (url.split("/").pop() ?? "").slice(0, 200) }],
      )
      .slice(0, 50),
  };
}

/** Beside the shape: right of it, else left, else under it. On a narrow studio, along the bottom. */
function place(view: View, shape: Shape, size: { w: number; h: number }, height: number) {
  if (size.w < 900) return { left: 12, bottom: 96, width: size.w - 24 };
  const box = onScreen(view, shape);
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
  const top = clamp(box.top, 76, size.h - 100 - height);
  const right = box.left + box.width + GAP;
  if (right + WIDTH <= size.w - 8) return { left: right, top, width: WIDTH };
  const left = box.left - GAP - WIDTH;
  if (left >= 8) return { left, top, width: WIDTH };
  return {
    left: clamp(box.left + box.width / 2 - WIDTH / 2, 8, size.w - WIDTH - 8),
    top: clamp(box.top + box.height + 14, 76, size.h - 100 - height),
    width: WIDTH,
  };
}

/** The outline of a shape, to keep the busy dots inside it. */
function outline(shape: Shape, zoom: number): CSSProperties {
  if (shape.type === "sphere") return { borderRadius: "50%" };
  if ((shape.type === "free" || shape.type === "sketch") && shape.points.length >= 3) {
    const points = shape.points.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(", ");
    return { clipPath: `polygon(${points})` };
  }
  return { borderRadius: 8 * zoom };
}

interface Job {
  frameId: string;
  shapeId: string;
  controller: AbortController;
}

/**
 * "Ask Claude": the prompt box beside the selected shape, and the busy dots over the one being
 * filled. Rendered only for a provider with `fillShape`. It stays mounted when the selection moves
 * on, so an answer still finds its shape; one that was deleted meanwhile gets nothing.
 */
export function FillLayer({
  doc,
  frame,
  frameId,
  selected,
  view,
  size,
  onFilled,
}: {
  doc: SiteDocument;
  frame: Frame;
  frameId: string;
  /** The shape to ask about; null when the box has no place (an item is picked, a viewer). */
  selected: Shape | null;
  view: View;
  size: { w: number; h: number };
  /** Told what was just filled, so a placed model gets its still picture. `group` joins it to the step. */
  onFilled: (frameId: string, shape: Shape, group: string) => void;
}) {
  const edit = useEditor((s) => s.edit);
  const { mutateAsync } = useFillShape(SITE_ID);
  // The words typed for each shape, so they are still there after an error or another selection.
  const [prompts, setPrompts] = useState<Record<string, string>>({});
  const [job, setJob] = useState<Job | null>(null);
  const [problem, setProblem] = useState<{ shapeId: string; text: string } | null>(null);
  const [status, setStatus] = useState("");
  const [filled, setFilled] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  // The reveal: the new content develops out of the grid's dots, once.
  useEffect(() => {
    if (!filled) return;
    const element = document.getElementById(shapeAnchor(filled));
    element?.classList.add("cv-develop");
    const timer = setTimeout(() => {
      element?.classList.remove("cv-develop");
      setFilled(null);
    }, 1000);
    return () => {
      clearTimeout(timer);
      element?.classList.remove("cv-develop");
    };
  }, [filled]);

  const ask = async (shape: Shape) => {
    const prompt = (prompts[shape.id] ?? "").trim();
    if (!prompt) return field.current?.focus();
    const controller = new AbortController();
    running.current = controller;
    setJob({ frameId, shapeId: shape.id, controller });
    setProblem(null);
    setStatus(`Claude is filling this ${KIND[shape.type]}`);
    try {
      const result = await mutateAsync({
        request: requestFor(doc, shape, prompt),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (result.kind === "unsupported") {
        setStatus("");
        return setProblem({ shapeId: shape.id, text: result.reason });
      }
      const group = `fill:${crypto.randomUUID()}`;
      let done: Shape | null = null;
      // The shape as it is now, not as it was when asked: it may have moved, or be gone.
      edit((draft) => {
        const page = frameOf(draft, frameId);
        const now = page?.shapes.find((candidate) => candidate.id === shape.id);
        if (!page || !now) return;
        const next = applyFill(now, result, newItemId);
        if (result.kind === "layout") {
          const others = { ...page, shapes: page.shapes.filter((other) => other !== now) };
          next.name = uniqueName(others, result.name);
        }
        putShape(draft, frameId, next);
        done = next;
      }, group);
      if (!done) return setStatus("");
      setStatus("Shape filled");
      setPrompts((all) => ({ ...all, [shape.id]: "" }));
      setFilled(shape.id);
      onFilled(frameId, done, group);
    } catch (error) {
      if (controller.signal.aborted) return;
      setStatus("");
      setProblem({ shapeId: shape.id, text: describeError(error) });
    } finally {
      // A stopped request settles late: it must not end the one that was asked after it.
      setJob((current) => (current?.controller === controller ? null : current));
    }
  };
  const stop = () => {
    job?.controller.abort();
    setJob(null);
    setStatus("Stopped");
  };

  const busy = job?.frameId === frameId ? frame.shapes.find((s) => s.id === job.shapeId) : null;
  // A shape deleted while it was being filled leaves nothing to wait for.
  useEffect(() => {
    if (job && job.frameId === frameId && !busy) job.controller.abort();
  }, [job, busy, frameId]);
  const shape = selected && selected.type !== "loose" ? selected : null;
  const mine = !!shape && job?.shapeId === shape.id;
  const empty = !!shape && shape.items.length === 0;
  const prompt = shape ? (prompts[shape.id] ?? "") : "";
  const tries = shape && empty && !mine && !prompt ? TRY[shape.type] : [];
  const title = !shape
    ? ""
    : mine
      ? `Claude is filling this ${KIND[shape.type]}`
      : empty
        ? `Ask Claude to fill this ${KIND[shape.type]}`
        : "Ask Claude for a change";

  return (
    <>
      <p role="status" className="sr-only">
        {status}
      </p>
      {busy && (
        <div
          aria-hidden="true"
          data-testid="fill-busy"
          className="cv-busy pointer-events-none absolute"
          style={{ ...onScreen(view, busy), ...outline(busy, view.z) }}
        />
      )}
      {shape && (
        <div
          data-prompt
          role="group"
          aria-label={title}
          className="absolute z-10 flex flex-col gap-2 rounded border-2 border-(--cv-sig) bg-card px-3.5 py-3 text-card-foreground"
          style={place(view, shape, size, shape.items.length || prompt ? 200 : 300)}
        >
          <label htmlFor="ask-claude" className="text-[13px] text-muted-foreground">
            {title}
          </label>
          <Textarea
            id="ask-claude"
            ref={field}
            rows={3}
            maxLength={1000}
            value={prompt}
            disabled={mine}
            placeholder={
              empty
                ? "Describe what goes in this shape"
                : "Make it dark, add a button, or swap it for a gallery"
            }
            onChange={(event) => setPrompts((all) => ({ ...all, [shape.id]: event.target.value }))}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (!job) void ask(shape);
            }}
            className="resize-none border-0 bg-transparent p-0 text-base shadow-none md:text-base"
          />
          {tries.length > 0 && (
            <div className="flex flex-col border-t pt-1.5">
              {tries.map((suggestion) => (
                <Button
                  key={suggestion}
                  variant="ghost"
                  size="sm"
                  className="-mx-2.5 justify-start font-normal"
                  onClick={() => {
                    setPrompts((all) => ({ ...all, [shape.id]: suggestion }));
                    field.current?.focus();
                  }}
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          )}
          {problem?.shapeId === shape.id && !mine && (
            <p role="alert" className="text-[13px] text-destructive">
              {problem.text}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-muted-foreground">
              {shape.w} by {shape.h}
            </span>
            <Button
              size="sm"
              variant={mine ? "outline" : "default"}
              // One fill at a time.
              disabled={!!job && !mine}
              className={cn(!mine && "bg-(--cv-sig) text-(--cv-sigfg) hover:bg-(--cv-sig)/90")}
              onClick={() => (mine ? stop() : void ask(shape))}
            >
              {mine ? "Stop" : empty ? "Fill shape" : "Change shape"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Demo: scripted answers, no AI yet</p>
        </div>
      )}
    </>
  );
}

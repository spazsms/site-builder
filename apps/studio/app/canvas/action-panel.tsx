import {
  LinkUrlSchema,
  type Action,
  type Frame,
  type Item,
  type Shape,
  type SiteDocument,
} from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@site-builder/ui/components/popover";
import { MousePointerClick } from "lucide-react";
import { useId, useState } from "react";
import { BarButton } from "./bar-button";
import { FrameThumb } from "./frame-thumb";

/** Items that do something when they are clicked. */
export type Clickable = Extract<Item, { action: Action }>;
export const isClickable = (item: Item): item is Clickable => "action" in item;

/** What the item bar needs to know to connect an item: the places it can lead to. */
export interface ActionContext {
  doc: SiteDocument;
  /** The frame the item is in: a shape of it is something to scroll to. */
  frame: Frame;
  /** A modal has no page to scroll, but it can be closed. */
  inModal: boolean;
  openPageId: string;
  /** Opens the Connect dialog for this item. */
  onConnect: (kind: "modal" | "page") => void;
  /** Puts an email field in the button's shape, so the button has something to send. */
  onAddField: () => void;
  /** Opens the modal or page that an action leads to, for editing. */
  onGo: (action: Action) => void;
}

const LABELS: Record<Action["type"], string> = {
  none: "Do nothing",
  page: "Go to a page",
  modal: "Open a modal",
  link: "Open a web link",
  shape: "Scroll to a shape",
  form: "Send the form",
  close: "Close this modal",
};

/** The kinds of action this item may have here, in the design's order. */
export function actionTypes(item: Clickable, inModal: boolean): Action["type"][] {
  return (["none", "page", "modal", "link", "shape", "form", "close"] as const).filter(
    (type) =>
      (type !== "shape" || !inModal) &&
      (type !== "form" || item.type === "button") &&
      (type !== "close" || inModal),
  );
}

/**
 * The id of a target that is not chosen yet. The schema needs an id, and no page, modal or shape has
 * this one, so the item shows as not connected: disabled on the page, and listed when publishing.
 */
export const NOT_CONNECTED = "not-connected";

/** What a new action of this kind starts as: the target is left for a person to choose. */
function fresh(type: Exclude<Action["type"], "link">): Action {
  switch (type) {
    case "page":
      return { type, pageId: NOT_CONNECTED };
    case "modal":
      return { type, modalId: NOT_CONNECTED };
    case "shape":
      return { type, shapeId: NOT_CONNECTED };
    default:
      return { type };
  }
}

/** "When clicked": what the item does, and where it leads. */
export function ActionPanel({
  item,
  shape,
  context,
  onChange,
}: {
  item: Clickable;
  /** The shape that holds the item: a form is the fields of one shape and its button. */
  shape: Shape;
  context: ActionContext;
  onChange: (action: Action) => void;
}) {
  const id = useId();
  const { doc, frame, inModal } = context;
  const { action } = item;
  // A web address is saved once it is a valid one, so until then "link" is only what is shown.
  const [linking, setLinking] = useState(false);
  const [href, setHref] = useState(action.type === "link" ? action.href : "");
  const type = linking ? "link" : action.type;
  const badHref = href !== "" && !LinkUrlSchema.safeParse(href).success;
  const target =
    action.type === "modal"
      ? doc.modals.find((m) => m.id === action.modalId)
      : action.type === "page"
        ? doc.pages.find((p) => p.id === action.pageId)
        : undefined;
  const kind = action.type === "modal" ? "modal" : "page";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton title="What happens when this is clicked">
          <MousePointerClick className="size-[18px]" />
          Action
        </BarButton>
      </PopoverTrigger>
      <PopoverContent className="grid w-80 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-act`}>When clicked</Label>
          <select
            id={`${id}-act`}
            value={type}
            onChange={(event) => {
              const next = event.target.value as Action["type"];
              setLinking(next === "link");
              if (next !== "link") onChange(fresh(next));
            }}
            className="h-9 rounded-lg border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)"
          >
            {actionTypes(item, inModal).map((type) => (
              <option key={type} value={type}>
                {LABELS[type]}
              </option>
            ))}
          </select>
        </div>
        {!linking &&
          (action.type === "modal" || action.type === "page") &&
          (target ? (
            <div className="flex items-center gap-3 rounded-lg border p-2.5">
              <FrameThumb
                frame={
                  "frame" in target
                    ? target.frame
                    : (target.canvas ?? { w: 960, h: 600, shapes: [] })
                }
                background={doc.theme.colors.bg}
              />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate font-medium">
                  {"name" in target ? target.name : target.seo.title}
                </span>
                <span className="-ml-2 flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="px-2 text-(--cv-sig)"
                    onClick={() => context.onGo(action)}
                  >
                    {kind === "modal" ? "Edit modal" : "Open page"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="px-2 text-(--cv-sig)"
                    onClick={() => context.onConnect(kind)}
                  >
                    Change
                  </Button>
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-lg border-[1.5px] border-dashed p-2.5 pl-3">
              <span>No {kind} connected yet</span>
              <Button size="sm" onClick={() => context.onConnect(kind)}>
                Connect a {kind}
              </Button>
            </div>
          ))}
        {type === "link" && (
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-href`}>Web address</Label>
            <Input
              id={`${id}-href`}
              value={href}
              placeholder="https://"
              aria-invalid={badHref}
              onChange={(event) => {
                setHref(event.target.value);
                if (LinkUrlSchema.safeParse(event.target.value).success) {
                  onChange({ type: "link", href: event.target.value });
                }
              }}
            />
            {badHref && (
              <p role="alert" className="text-xs text-destructive">
                Use an https:// address, a mailto: or tel: link, or a path such as /specs.
              </p>
            )}
          </div>
        )}
        {item.type === "button" && type === "none" && (
          <p className="text-xs text-muted-foreground">
            With no action the button is disabled on the page.
          </p>
        )}
        {type === "form" && !shape.items.some((each) => each.type === "field") && (
          <div className="grid justify-items-start gap-2">
            <p role="status" className="text-xs text-muted-foreground">
              This shape has no email field, so the button is disabled. A field and its button go in
              the same shape.
            </p>
            <Button size="sm" onClick={context.onAddField}>
              Add an email field
            </Button>
          </div>
        )}
        {action.type === "shape" && type === "shape" && (
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-shape`}>Shape</Label>
            <select
              id={`${id}-shape`}
              value={action.shapeId}
              onChange={(event) => onChange({ type: "shape", shapeId: event.target.value })}
              className="h-9 rounded-lg border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)"
            >
              <option value="" disabled>
                Choose a shape
              </option>
              {frame.shapes.map((shape) => (
                <option key={shape.id} value={shape.id}>
                  {shape.name || shape.type}
                </option>
              ))}
            </select>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

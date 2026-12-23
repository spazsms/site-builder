import { useObjectParts } from "@site-builder/canvas";
import type { Item, Shape, SiteDocument } from "@site-builder/schema";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@site-builder/ui/components/popover";
import { Switch } from "@site-builder/ui/components/switch";
import { Subtitles, Tag, Trash2, Upload } from "lucide-react";
import { useId, useState } from "react";
import { BarButton, Divider, ITEM_ICON, LayerButtons } from "./bar-button";
import { contrastMessage, lowContrast, textColour } from "./contrast";
import { ITEM_KINDS, itemLabel, SLOT_KINDS, type ItemKind } from "./items";
import { TextControls } from "./text-controls";
import { PanelsPopover } from "./panels-popover";
import { ActionPanel, isClickable, type ActionContext } from "./action-panel";

/** Said once the model of a taken-apart object turns out to be in one piece. */
function OnePart({ itemId }: { itemId: string }) {
  const parts = useObjectParts(itemId);
  if (parts !== 1) return null;
  return (
    <p role="status" className="px-2.5 pt-1 pb-1.5 text-xs text-muted-foreground">
      This model has one part, so it cannot come apart.
    </p>
  );
}

/** What the bar over the selected item does. */
export interface ItemActions {
  /** `group` joins the keystrokes of one field into one undo step. */
  onChange: (item: Item, group?: string) => void;
  onDelete: () => void;
  /** Moves the item one place in its shape's paint order. */
  onStep: (step: 1 | -1) => void;
  /** Opens the media library to choose the file for this item, or for one of its panels. */
  onChoose: (panelId?: string) => void;
  /** False for a role that may not add or change files. */
  canMedia: boolean;
  /** The places an item can lead to, and how to open the Connect dialog. */
  context: ActionContext;
}

/** Picture alt text: a text alternative, or "Decorative" when the picture says nothing a reader needs. */
function AltText({
  item,
  onChange,
}: {
  item: Extract<Item, { alt: string }>;
  onChange: (alt: string) => void;
}) {
  const id = useId();
  // Alt text left empty is how the document says "decorative"; the switch is on until words are typed.
  const [decorative, setDecorative] = useState(item.alt === "");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton title="Text alternative for people who cannot see the picture">
          <Subtitles className="size-[18px]" />
          Alt text
        </BarButton>
      </PopoverTrigger>
      <PopoverContent className="grid w-80 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-alt`}>Text alternative</Label>
          <Input
            id={`${id}-alt`}
            value={item.alt}
            maxLength={1000}
            disabled={decorative}
            placeholder="Describe the picture"
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={`${id}-decorative`}>Decorative</Label>
          <Switch
            id={`${id}-decorative`}
            checked={decorative}
            onCheckedChange={(on) => {
              setDecorative(on);
              if (on) onChange("");
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Decorative pictures are skipped by screen readers. Use it for a picture that only adds
          mood.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** The visible name of a button, or the label that tells a reader what a file or a 3D scene is. */
function LabelField({
  item,
  onChange,
}: {
  item: Extract<Item, { label: string }>;
  onChange: (label: string) => void;
}) {
  const id = useId();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton title="Change the label">
          <Tag className="size-[18px]" />
          Label
        </BarButton>
      </PopoverTrigger>
      <PopoverContent className="grid w-72 gap-1.5">
        <Label htmlFor={id}>{item.type === "button" ? "Button text" : "Label"}</Label>
        <Input
          id={id}
          value={item.label}
          maxLength={200}
          onChange={(event) => onChange(event.target.value)}
        />
      </PopoverContent>
    </Popover>
  );
}

/** The toolbar over the selected item: its file, its words for readers, and delete. */
export function ItemBar({
  item,
  shape,
  theme,
  actions,
  style,
}: {
  item: Item;
  /** The shape that holds the item: what is behind a text decides its contrast. */
  shape: Shape;
  theme: SiteDocument["theme"];
  actions: ItemActions;
  style: React.CSSProperties;
}) {
  const kind = ITEM_KINDS.find((candidate) => candidate.type === item.type);
  const Icon = kind ? ITEM_ICON[item.type as ItemKind] : null;
  const slot = SLOT_KINDS[item.type];
  const group = `item:${item.id}`;
  const warning = item.type === "text" ? lowContrast(item, shape, theme) : null;
  return (
    <div
      className="absolute z-10 w-max max-w-[calc(100vw-16px)] overflow-x-auto rounded-xl border bg-card p-1 text-card-foreground max-[900px]:right-2 max-[900px]:left-2! max-[900px]:w-auto max-[900px]:[--bar-x:0%]"
      style={style}
    >
      <div
        role="toolbar"
        aria-label={`${itemLabel(item)}, item tools`}
        className="flex items-center gap-0.5"
      >
        {kind && Icon && (
          <span className="flex items-center gap-1.5 px-2.5 text-xs font-medium text-muted-foreground">
            <Icon className="size-4" aria-hidden="true" />
            {kind.label}
          </span>
        )}
        {item.type === "text" && (
          <TextControls
            item={item}
            colour={textColour(item, shape, theme)}
            onChange={(next, changeGroup) => actions.onChange(next, changeGroup)}
          />
        )}
        {slot && "assetId" in item && (
          <BarButton
            disabled={!actions.canMedia}
            onClick={() => actions.onChoose()}
            title={item.assetId ? "Replace the file" : "Choose a file from the library"}
          >
            <Upload className="size-[18px]" />
            {item.assetId ? "Replace" : "Choose"}
          </BarButton>
        )}
        {(item.type === "image" || item.type === "gif") && (
          <AltText
            item={item}
            onChange={(alt) => actions.onChange({ ...item, alt }, `${group}:alt`)}
          />
        )}
        {(item.type === "button" ||
          item.type === "video" ||
          item.type === "pdf" ||
          item.type === "object") && (
          <LabelField
            item={item}
            onChange={(label) => actions.onChange({ ...item, label }, `${group}:label`)}
          />
        )}
        {(item.type === "track" || item.type === "stack") && (
          <PanelsPopover
            item={item}
            onChange={actions.onChange}
            onChoose={actions.onChoose}
            canMedia={actions.canMedia}
          />
        )}
        {isClickable(item) && (
          <ActionPanel
            key={item.id}
            item={item}
            shape={shape}
            context={actions.context}
            onChange={(action) => actions.onChange({ ...item, action }, `${group}:action`)}
          />
        )}
        <Divider />
        <LayerButtons
          at={shape.items.findIndex((each) => each.id === item.id)}
          count={shape.items.length}
          onStep={actions.onStep}
        />
        <BarButton onClick={actions.onDelete} title="Delete this item">
          <Trash2 className="size-[18px]" />
          Delete
        </BarButton>
      </div>
      {item.type === "object" && item.mode === "parts" && <OnePart itemId={item.id} />}
      {warning && (
        <p role="status" className="px-2.5 pt-1 pb-1.5 text-xs text-muted-foreground">
          {contrastMessage(warning)}
        </p>
      )}
    </div>
  );
}

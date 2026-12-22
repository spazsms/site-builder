import type { Item, Panel } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@site-builder/ui/components/popover";
import { Textarea } from "@site-builder/ui/components/textarea";
import { ArrowDown, ArrowUp, GalleryHorizontal, Layers, Trash2 } from "lucide-react";
import { useId } from "react";
import { BarButton } from "./bar-button";

type PanelsItem = Extract<Item, { type: "track" | "stack" }>;

/** The schema's limit. */
const MAX_PANELS = 20;

const newPanel = (number: number, noun: string): Panel => ({
  id: `p-${crypto.randomUUID().slice(0, 8)}`,
  heading: `${noun} ${number}`,
  text: "",
  assetId: null,
  bg: "#10131c",
  fg: "#ffffff",
});

/** The panels of a gallery, or the cards of a stack: their words, pictures, colours and order. */
export function PanelsPopover({
  item,
  onChange,
  onChoose,
  canMedia,
}: {
  item: PanelsItem;
  /** `group` joins the keystrokes of one field into one undo step. */
  onChange: (item: PanelsItem, group?: string) => void;
  /** Opens the media library for one panel's picture. */
  onChoose: (panelId: string) => void;
  canMedia: boolean;
}) {
  const id = useId();
  const stack = item.type === "stack";
  const noun = stack ? "Card" : "Panel";
  const Icon = stack ? Layers : GalleryHorizontal;
  const set = (panels: Panel[], group?: string) => onChange({ ...item, panels }, group);
  const edit = (panel: Panel, change: Partial<Panel>, field: string) =>
    set(
      item.panels.map((other) => (other.id === panel.id ? { ...panel, ...change } : other)),
      `item:${item.id}:${panel.id}:${field}`,
    );
  const move = (from: number, to: number) => {
    const panels = [...item.panels];
    panels.splice(to, 0, ...panels.splice(from, 1));
    set(panels);
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton title={`Edit the ${noun.toLowerCase()}s`}>
          <Icon className="size-[18px]" />
          {noun}s
        </BarButton>
      </PopoverTrigger>
      <PopoverContent className="grid max-h-[60vh] w-80 gap-3 overflow-y-auto">
        <ul className="grid gap-3">
          {item.panels.map((panel, index) => {
            const name = `${noun} ${index + 1}`;
            const field = `${id}-${panel.id}`;
            return (
              <li key={panel.id}>
                <fieldset className="grid gap-2 rounded-lg border p-2.5">
                  <legend className="px-1 text-xs font-medium">{name}</legend>
                  <Label htmlFor={`${field}-heading`}>Heading</Label>
                  <Input
                    id={`${field}-heading`}
                    value={panel.heading}
                    maxLength={200}
                    onChange={(event) => edit(panel, { heading: event.target.value }, "heading")}
                  />
                  <Label htmlFor={`${field}-text`}>Text</Label>
                  <Textarea
                    id={`${field}-text`}
                    value={panel.text}
                    onChange={(event) => edit(panel, { text: event.target.value }, "text")}
                  />
                  <div className="flex items-center gap-3 text-xs">
                    <label className="flex items-center gap-1.5">
                      Colour
                      <input
                        type="color"
                        value={panel.bg}
                        onChange={(event) => edit(panel, { bg: event.target.value }, "bg")}
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      Words
                      <input
                        type="color"
                        value={panel.fg}
                        onChange={(event) => edit(panel, { fg: event.target.value }, "fg")}
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!canMedia}
                      onClick={() => onChoose(panel.id)}
                    >
                      {panel.assetId ? "Replace picture" : "Add picture"}
                    </Button>
                    {panel.assetId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => edit(panel, { assetId: null }, "picture")}
                      >
                        Remove picture
                      </Button>
                    )}
                    <span className="ml-auto" />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Move ${name} up`}
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Move ${name} down`}
                      disabled={index === item.panels.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${name}`}
                      onClick={() => set(item.panels.filter((other) => other.id !== panel.id))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ul>
        <Button
          variant="outline"
          disabled={item.panels.length >= MAX_PANELS}
          onClick={() => set([...item.panels, newPanel(item.panels.length + 1, noun)])}
        >
          Add a {noun.toLowerCase()}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

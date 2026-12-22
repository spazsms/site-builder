import { FONT_NAMES, type SiteDocument } from "@site-builder/schema";
import { Label } from "@site-builder/ui/components/label";
import { Slider } from "@site-builder/ui/components/slider";
import { ToggleGroup, ToggleGroupItem } from "@site-builder/ui/components/toggle-group";
import { useId } from "react";

type Theme = SiteDocument["theme"];

const MAX_RADIUS = 48;
const MOTIONS = [
  ["off", "Off"],
  ["subtle", "Subtle"],
  ["full", "Full"],
] as const;

/**
 * "Site theme": the colours, the heading font, the corner radius and how much the site moves. A role
 * that may not change the theme sees the same panel with every control off. `onChange` takes the
 * whole next theme and a group, so a drag of a colour or the slider is one undo step.
 */
export function ThemePanel({
  theme,
  canChange,
  onChange,
}: {
  theme: Theme;
  canChange: boolean;
  onChange: (next: Theme, group?: string) => void;
}) {
  const ids = useId();
  const colour = (key: keyof Theme["colors"], label: string) => (
    <div className="flex items-center justify-between">
      <Label htmlFor={`${ids}-${key}`} className="font-normal">
        {label}
      </Label>
      <input
        id={`${ids}-${key}`}
        type="color"
        disabled={!canChange}
        value={theme.colors[key]}
        onChange={(event) =>
          onChange(
            { ...theme, colors: { ...theme.colors, [key]: event.target.value.toLowerCase() } },
            `theme:${key}`,
          )
        }
        className="size-9 shrink-0 cursor-pointer rounded-lg border bg-transparent p-1 disabled:cursor-not-allowed disabled:opacity-50"
      />
    </div>
  );
  // A site from before the canvas may use a font that this list lacks: keep it choosable.
  const fonts: string[] = [...FONT_NAMES];
  if (!fonts.includes(theme.fonts.heading)) fonts.unshift(theme.fonts.heading);
  return (
    <aside
      aria-label="Site theme"
      className="absolute top-[76px] right-4 z-10 flex w-[264px] flex-col gap-3.5 rounded-xl border bg-card p-4 text-card-foreground"
    >
      <h2 className="text-base font-semibold">Site theme</h2>
      {!canChange && (
        <p className="text-xs text-muted-foreground">Only an owner or an admin can change this.</p>
      )}
      <div className="grid gap-2">
        {colour("bg", "Background")}
        {colour("ink", "Text")}
        {colour("accent", "Accent")}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${ids}-font`}>Heading font</Label>
        <select
          id={`${ids}-font`}
          disabled={!canChange}
          value={theme.fonts.heading}
          onChange={(event) =>
            onChange({ ...theme, fonts: { ...theme.fonts, heading: event.target.value } })
          }
          className="h-9 rounded-lg border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig) disabled:opacity-50"
        >
          {fonts.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <div className="flex justify-between">
          <Label htmlFor={`${ids}-radius`}>Corner radius</Label>
          <span className="text-muted-foreground">{theme.radius} px</span>
        </div>
        <Slider
          id={`${ids}-radius`}
          aria-label="Corner radius"
          min={0}
          max={MAX_RADIUS}
          step={1}
          disabled={!canChange}
          value={[Math.min(theme.radius, MAX_RADIUS)]}
          onValueChange={([radius]) => onChange({ ...theme, radius: radius! }, "theme:radius")}
        />
      </div>
      <div className="grid gap-1.5">
        <span id={`${ids}-motion`}>Motion</span>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-labelledby={`${ids}-motion`}
          disabled={!canChange}
          value={theme.motion}
          onValueChange={(value) =>
            value && onChange({ ...theme, motion: value as Theme["motion"] })
          }
          className="w-full"
        >
          {MOTIONS.map(([value, label]) => (
            <ToggleGroupItem key={value} value={value} className="flex-1">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </aside>
  );
}

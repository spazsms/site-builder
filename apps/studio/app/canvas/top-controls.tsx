import { Button } from "@site-builder/ui/components/button";
import { ToggleGroup, ToggleGroupItem } from "@site-builder/ui/components/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@site-builder/ui/components/tooltip";
import { Monitor, Moon, Redo2, Smartphone, Sun, Tablet, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import type { Device } from "./board";
import type { StudioTheme } from "./studio-theme";

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />;
}

function Hint({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Screen size, undo and redo, the site's theme, the studio's light or dark colours, Preview and Publish. Top right. */
export function TopControls({
  device,
  onDevice,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  theme,
  onFlipTheme,
  onTheme,
  themeOpen,
  onPreview,
  onPublish,
}: {
  device: Device;
  onDevice: (device: Device) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  theme: StudioTheme;
  onFlipTheme: () => void;
  /** Opens or closes the panel of the site's own theme. */
  onTheme: () => void;
  themeOpen: boolean;
  /** Opens the site full screen, as a visitor gets it. */
  onPreview: () => void;
  /** Absent for a role that may not publish. */
  onPublish?: () => void;
}) {
  const flip = theme === "dark" ? "Use light studio" : "Use dark studio";
  return (
    <div className="absolute top-4 right-4 z-10 flex h-12 items-center gap-1 rounded-xl border bg-card px-1.5 text-card-foreground max-[600px]:top-[68px] max-[600px]:right-2 max-[600px]:gap-0 max-[600px]:px-1 max-[600px]:[&>button]:px-2 max-[600px]:[&>span]:hidden">
      <ToggleGroup
        type="single"
        value={device}
        aria-label="Screen size"
        onValueChange={(value) => value && onDevice(value as Device)}
        className="gap-0.5 max-[900px]:hidden"
      >
        <ToggleGroupItem value="desktop" aria-label="Desktop">
          <Monitor />
        </ToggleGroupItem>
        <ToggleGroupItem value="tablet" aria-label="Tablet">
          <Tablet />
        </ToggleGroupItem>
        <ToggleGroupItem value="phone" aria-label="Phone">
          <Smartphone />
        </ToggleGroupItem>
      </ToggleGroup>
      <Divider />
      <Hint label="Undo">
        <Button variant="ghost" size="icon" aria-label="Undo" disabled={!canUndo} onClick={onUndo}>
          <Undo2 />
        </Button>
      </Hint>
      <Hint label="Redo">
        <Button variant="ghost" size="icon" aria-label="Redo" disabled={!canRedo} onClick={onRedo}>
          <Redo2 />
        </Button>
      </Hint>
      <Divider />
      <Button variant="ghost" aria-pressed={themeOpen} onClick={onTheme}>
        Theme
      </Button>
      <Hint label={flip}>
        <Button variant="ghost" size="icon" aria-label={flip} onClick={onFlipTheme}>
          {theme === "dark" ? <Sun /> : <Moon />}
        </Button>
      </Hint>
      <Button variant="ghost" onClick={onPreview}>
        Preview
      </Button>
      {onPublish && <Button onClick={onPublish}>Publish</Button>}
    </div>
  );
}

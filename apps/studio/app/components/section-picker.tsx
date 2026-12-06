import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import type { BlockChoice } from "../lib/sections";

/** The list of blocks to add. Choosing one calls back and the caller closes the dialog. */
export function SectionPicker({
  choices,
  onChoose,
  onClose,
}: {
  choices: BlockChoice[];
  onChoose: (type: string) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add section</DialogTitle>
          <DialogDescription>It goes after the selected section.</DialogDescription>
        </DialogHeader>
        <ul className="grid max-h-[60vh] gap-2 overflow-y-auto sm:grid-cols-2">
          {choices.map(({ type, label, thumbnail }) => (
            <li key={type}>
              <button
                type="button"
                onClick={() => onChoose(type)}
                className="flex w-full flex-col rounded-lg border bg-card px-3 py-2 text-left hover:border-selection hover:bg-selection-tint focus-visible:ring-2 focus-visible:ring-selection focus-visible:outline-none"
              >
                {/* The demo sections are dark and often short: show them whole on a dark tile. */}
                <img
                  src={thumbnail}
                  alt=""
                  loading="lazy"
                  className="mb-2 aspect-video w-full rounded-md border bg-foreground object-contain object-top"
                />
                <span className="text-sm font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">{type}</span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

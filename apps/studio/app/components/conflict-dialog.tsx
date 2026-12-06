import { Button } from "@site-builder/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@site-builder/ui/components/dialog";

/** Blocks the studio until the user chooses: there is no third option that loses nothing. */
export function ConflictDialog({
  open,
  busy,
  failed,
  onReload,
  onKeepMine,
}: {
  open: boolean;
  busy: boolean;
  failed: boolean;
  onReload: () => void;
  onKeepMine: () => void;
}) {
  return (
    <Dialog open={open}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>This draft changed somewhere else</DialogTitle>
          <DialogDescription>
            Someone saved a newer version while you were editing. Reload to take their version and
            lose your unsaved edits, or keep yours and replace theirs.
          </DialogDescription>
        </DialogHeader>
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            That did not work. Check your connection and try again.
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onReload}>
            Reload their version
          </Button>
          <Button disabled={busy} onClick={onKeepMine}>
            Keep mine
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

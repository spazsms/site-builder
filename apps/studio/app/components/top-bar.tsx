import type { Role, User } from "@site-builder/sdk";
import { Avatar, AvatarFallback } from "@site-builder/ui/components/avatar";
import { Badge } from "@site-builder/ui/components/badge";
import { Button } from "@site-builder/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@site-builder/ui/components/tooltip";
import { Box, Eye, History, Images, Inbox, LogOut, Redo2, Undo2, Users } from "lucide-react";
import type { ReactNode } from "react";
import { can } from "../lib/permissions";
import { SaveBadge, type BadgeStatus } from "./save-badge";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** A disabled button cannot be hovered, so the tooltip hangs on a wrapper. */
function Hint({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>{children}</span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function TopBar({
  siteName,
  pageName,
  accent,
  saveStatus,
  me,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenMedia,
  onOpenMembers,
  onOpenHistory,
  onOpenSubmissions,
  onPublish,
  onSignOut,
}: {
  siteName: string;
  pageName: string;
  /** The site theme's accent colour, shown as a swatch in the site badge. */
  accent: string;
  saveStatus: BadgeStatus;
  me: { user: User; role: Role } | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenMedia: () => void;
  /** Shown to owners and admins. */
  onOpenMembers?: () => void;
  /** Shown to every role. */
  onOpenHistory?: () => void;
  /** Shown to owners and admins. */
  onOpenSubmissions?: () => void;
  /** Shown to owners and admins. */
  onPublish?: () => void;
  /** Absent when the backend has no sessions. */
  onSignOut?: () => void | Promise<void>;
}) {
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-3 border-b bg-card px-4 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Box className="size-4" aria-hidden="true" />
        </div>
        <span className="font-semibold">Studio</span>
        <span className="text-input" aria-hidden="true">
          /
        </span>
        <Badge variant="outline" className="max-w-48 gap-1.5 px-2.5 text-sm font-medium">
          <span
            data-testid="accent-swatch"
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <span className="truncate">{siteName}</span>
        </Badge>
        <span className="text-input" aria-hidden="true">
          /
        </span>
        <span className="truncate text-muted-foreground">{pageName}</span>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-1">
        <SaveBadge status={saveStatus} />
        <Hint label="Undo">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Undo"
            aria-keyshortcuts="Control+Z Meta+Z"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2 />
          </Button>
        </Hint>
        <Hint label="Redo">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Redo"
            aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
            disabled={!canRedo}
            onClick={onRedo}
          >
            <Redo2 />
          </Button>
        </Hint>
        <Button variant="outline" className="ml-2" onClick={onOpenMedia}>
          <Images /> Media
        </Button>
        {onOpenMembers && can(me?.role, "members") && (
          <Button variant="outline" onClick={onOpenMembers}>
            <Users /> Members
          </Button>
        )}
        {onOpenSubmissions && can(me?.role, "submissions") && (
          <Button variant="outline" onClick={onOpenSubmissions}>
            <Inbox /> Submissions
          </Button>
        )}
        {onOpenHistory && me && (
          <Button variant="outline" onClick={onOpenHistory}>
            <History /> History
          </Button>
        )}
        <Button variant="outline" disabled>
          <Eye /> Preview
        </Button>
        {onPublish && can(me?.role, "publish") && <Button onClick={onPublish}>Publish</Button>}
        {me && (
          <div className="ml-2 flex items-center gap-2 border-l pl-3">
            <Avatar>
              <AvatarFallback>{initials(me.user.name)}</AvatarFallback>
            </Avatar>
            <Badge variant="secondary" className="capitalize">
              {me.role}
            </Badge>
            {onSignOut && (
              <Hint label="Sign out">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Sign out"
                  onClick={() => void onSignOut()}
                >
                  <LogOut />
                </Button>
              </Hint>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

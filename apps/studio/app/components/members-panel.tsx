import { ApiError, mayAssignRole, RoleSchema, ValidationError } from "@site-builder/sdk";
import type { Member, Role } from "@site-builder/sdk";
import { useMembers, useSetRole } from "@site-builder/sdk/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import { ToggleGroup, ToggleGroupItem } from "@site-builder/ui/components/toggle-group";
import { useState } from "react";

// Lowest first, as a scale.
const ROLES = [...RoleSchema.options].reverse();

function describe(error: unknown) {
  if (error instanceof ValidationError && error.errors.length > 0) {
    return error.errors.map((e) => e.detail).join(" ");
  }
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Try again.";
}

/**
 * The site's members and their roles, for owners and admins. The choices follow `mayAssignRole`;
 * the server checks the same rules (and keeps one owner), and its refusals show on the row.
 */
export function MembersPanel({
  open,
  onOpenChange,
  siteId,
  me,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteId: string;
  me: Member;
}) {
  const members = useMembers(siteId, open);
  const setRole = useSetRole(siteId);
  const [failure, setFailure] = useState<{ userId: string; message: string } | null>(null);

  function change(member: Member, role: Role) {
    setFailure(null);
    setRole.mutate(
      { userId: member.user.id, role },
      { onError: (error) => setFailure({ userId: member.user.id, message: describe(error) }) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Members</DialogTitle>
          <DialogDescription>
            Who can open this site and what they may change.
            {me.role === "admin" && " Only an owner can change an owner or make one."}
          </DialogDescription>
        </DialogHeader>
        {members.isPending && <p className="text-muted-foreground">Loading members…</p>}
        {members.error && (
          <p role="alert" className="text-destructive">
            {describe(members.error)}
          </p>
        )}
        <ul className="grid gap-2">
          {members.data?.map((member) => {
            const allowed = (role: Role) => mayAssignRole(me.role, member.role, role);
            const locked = ROLES.every((role) => role === member.role || !allowed(role));
            return (
              <li key={member.user.id} className="grid gap-1.5 rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {member.user.name}
                    {member.user.id === me.user.id && (
                      <span className="font-normal text-muted-foreground"> (you)</span>
                    )}
                  </span>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    value={member.role}
                    onValueChange={(role) =>
                      role && role !== member.role && change(member, role as Role)
                    }
                    aria-label={`Role of ${member.user.name}`}
                  >
                    {ROLES.map((role) => (
                      <ToggleGroupItem
                        key={role}
                        value={role}
                        className="capitalize"
                        disabled={setRole.isPending || (role !== member.role && !allowed(role))}
                      >
                        {role}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </div>
                {locked && (
                  <p className="text-xs text-muted-foreground">
                    Only an owner can change an owner.
                  </p>
                )}
                {failure?.userId === member.user.id && (
                  <p role="alert" className="text-destructive">
                    {failure.message}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

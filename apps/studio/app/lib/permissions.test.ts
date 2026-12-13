import { describe, expect, it } from "vitest";
import { can, type Permission } from "./permissions";

const ROWS: [string, Permission[]][] = [
  ["owner", ["edit", "structure", "media", "site", "publish", "members", "submissions"]],
  ["admin", ["edit", "structure", "media", "site", "publish", "members", "submissions"]],
  ["editor", ["edit", "structure", "media"]],
  ["viewer", []],
];

describe("can", () => {
  it.each(ROWS)("%s", (role, allowed) => {
    for (const permission of [
      "edit",
      "structure",
      "media",
      "site",
      "publish",
      "members",
      "submissions",
    ] as const) {
      expect(can(role as "owner", permission), `${role} ${permission}`).toBe(
        allowed.includes(permission),
      );
    }
  });

  it("denies everything without a role", () => {
    expect(can(null, "edit")).toBe(false);
    expect(can(undefined, "site")).toBe(false);
  });
});

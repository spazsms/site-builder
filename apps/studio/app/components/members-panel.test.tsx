import { createMemoryProvider } from "@site-builder/sdk";
import type { Member, Role } from "@site-builder/sdk";
import { createQueryClient, SiteDataRoot } from "@site-builder/sdk/react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import blank from "../../../../templates/blank.json";
import { MembersPanel } from "./members-panel";

const member = (role: Role): Member => ({ user: { id: role, name: `Ada ${role}` }, role });
const SEED = (["owner", "admin", "editor", "viewer"] as const).map(member);

/** The panel on a memory backend with one member per role, signed in as `role`. */
function show(role: Role, members: Member[] = SEED) {
  const me = members.find((m) => m.role === role) ?? member(role);
  const provider = createMemoryProvider([blank], { members, user: me.user });
  render(
    <SiteDataRoot provider={provider} client={createQueryClient()}>
      <MembersPanel open onOpenChange={() => {}} siteId="site_blank" me={me} />
    </SiteDataRoot>,
  );
  return provider;
}

const row = async (name: string) => screen.findByRole("radiogroup", { name: `Role of ${name}` });
const option = async (name: string, role: string) =>
  within(await row(name)).getByRole("radio", { name: role });

afterEach(cleanup);

describe("MembersPanel", () => {
  it("lets an owner change anyone, owners included", async () => {
    const provider = show("owner");
    expect((await option("Ada admin", "owner")).hasAttribute("disabled")).toBe(false);
    fireEvent.click(await option("Ada viewer", "editor"));
    await waitFor(async () =>
      expect((await option("Ada viewer", "editor")).getAttribute("aria-checked")).toBe("true"),
    );
    expect(
      (await provider.listMembers("site_blank")).find((m) => m.user.id === "viewer")?.role,
    ).toBe("editor");
  });

  it("locks owners for an admin, and never offers owner", async () => {
    show("admin");
    for (const role of ["viewer", "editor", "admin"]) {
      expect((await option("Ada owner", role)).hasAttribute("disabled")).toBe(true);
    }
    expect(screen.getByText("Only an owner can change an owner.")).toBeDefined();
    expect((await option("Ada viewer", "owner")).hasAttribute("disabled")).toBe(true);
    expect((await option("Ada viewer", "admin")).hasAttribute("disabled")).toBe(false);
  });

  it("shows the server's refusal on the row", async () => {
    show("owner");
    fireEvent.click(await option("Ada owner", "admin"));
    expect((await screen.findByRole("alert")).textContent).toBe("A site needs at least one owner.");
  });

  it("an editor who opens it anyway gets the server's 403", async () => {
    show("editor");
    expect((await screen.findByRole("alert")).textContent).toBe("Not allowed for your role");
  });
});

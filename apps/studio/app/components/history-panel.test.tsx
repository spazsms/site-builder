// @vitest-environment jsdom
import type { SiteDocument } from "@site-builder/schema";
import { createMemoryProvider } from "@site-builder/sdk";
import type { Member, Role } from "@site-builder/sdk";
import { createQueryClient, SiteDataRoot } from "@site-builder/sdk/react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import blank from "../../../../templates/blank.json";
import { HistoryPanel } from "./history-panel";

const id = blank.site.id;
const named = (name: string) => ({ ...blank, site: { ...blank.site, name } }) as SiteDocument;
const owner: Member = { user: { id: "owner", name: "Ada Owner" }, role: "owner" };

/** Two versions published by the owner ("One", then "Two"), shown to `role`. */
async function show(role: Role, unsaved = false) {
  const me: Member = role === "owner" ? owner : { user: { id: role, name: `Ada ${role}` }, role };
  const members = role === "owner" ? [owner] : [owner, me];
  const asOwner = createMemoryProvider([blank], { members, user: owner.user });
  await asOwner.saveDraft(id, named("One"), "1");
  const first = await asOwner.publish(id, "First");
  await asOwner.saveDraft(id, named("Two"), "2");
  await asOwner.publish(id);
  const provider = asOwner.as(me.user);
  const onRolledBack = vi.fn<(doc: SiteDocument) => void>();
  render(
    <SiteDataRoot provider={provider} client={createQueryClient()}>
      <HistoryPanel
        open
        onOpenChange={() => {}}
        siteId={id}
        canRollback={role === "owner" || role === "admin"}
        unsaved={unsaved}
        onRolledBack={onRolledBack}
      />
    </SiteDataRoot>,
  );
  const rows = await within(await screen.findByRole("list", { name: "Versions" })).findAllByRole(
    "listitem",
  );
  return { provider, first, rows, onRolledBack };
}

afterEach(cleanup);

describe("HistoryPanel", () => {
  it.each(["viewer", "editor"] as const)(
    "shows %s the versions without Roll back",
    async (role) => {
      const { rows } = await show(role);
      expect(rows).toHaveLength(2);
      expect(within(rows[0]!).getByText("Live")).toBeDefined();
      expect(within(rows[0]!).getByText("No note")).toBeDefined();
      expect(within(rows[1]!).getByText("First")).toBeDefined();
      expect(rows[1]!.textContent).toContain("Ada Owner");
      expect(screen.queryByRole("button", { name: /Roll back/ })).toBeNull();
    },
  );

  it("lets an owner roll back after confirming, and hands over the new draft", async () => {
    const { provider, rows, onRolledBack } = await show("owner");
    expect(within(rows[0]!).queryByRole("button")).toBeNull();
    fireEvent.click(within(rows[1]!).getByRole("button", { name: /Roll back/ }));
    const confirm = await screen.findByRole("dialog", { name: "Roll back?" });
    expect(within(confirm).queryByRole("alert")).toBeNull();
    fireEvent.click(within(confirm).getByRole("button", { name: "Roll back" }));

    await waitFor(() => expect(onRolledBack).toHaveBeenCalledOnce());
    expect(onRolledBack.mock.calls[0]![0].site.name).toBe("One");
    expect((await provider.getDraft(id)).doc.site.name).toBe("One");
    expect((await provider.getPublishedSite(id)).site.name).toBe("One");
  });

  it("warns that a rollback throws away unsaved edits", async () => {
    const { rows } = await show("admin", true);
    fireEvent.click(within(rows[1]!).getByRole("button", { name: /Roll back/ }));
    const confirm = await screen.findByRole("dialog", { name: "Roll back?" });
    expect(within(confirm).getByRole("alert").textContent).toMatch(/not saved yet/);
  });
});

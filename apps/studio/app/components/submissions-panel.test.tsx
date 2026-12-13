// @vitest-environment jsdom
import { createMemoryProvider } from "@site-builder/sdk";
import type { Member, Role } from "@site-builder/sdk";
import { createQueryClient, SiteDataRoot } from "@site-builder/sdk/react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import blank from "../../../../templates/blank.json";
import { SubmissionsPanel } from "./submissions-panel";

const id = blank.site.id;
const owner: Member = { user: { id: "owner", name: "Ada Owner" }, role: "owner" };

/** The panel as `role` sees it, over a site where visitors sent `count` submissions. */
async function show(role: Role, count: number, forms = ["contact"]) {
  const me: Member = role === "owner" ? owner : { user: { id: role, name: `Ada ${role}` }, role };
  const members = role === "owner" ? [owner] : [owner, me];
  const root = createMemoryProvider([blank], { members, user: owner.user });
  const visitor = root.as(null);
  for (let n = 1; n <= count; n++) {
    await visitor.submitForm(id, n % 2 ? "contact" : "news", {
      name: `Visitor ${n}`,
      note: "a\nb",
    });
  }
  render(
    <SiteDataRoot provider={root.as(me.user)} client={createQueryClient()}>
      <SubmissionsPanel open onOpenChange={() => {}} siteId={id} forms={forms} />
    </SiteDataRoot>,
  );
}

afterEach(cleanup);

describe("SubmissionsPanel", () => {
  it("says so when nothing was sent", async () => {
    await show("owner", 0);
    expect(await screen.findByText(/No submissions yet/)).toBeDefined();
    expect(screen.queryByRole("list", { name: "Submissions" })).toBeNull();
  });

  it("shows each submission's fields and date, newest first", async () => {
    await show("admin", 3);
    const rows = await within(
      await screen.findByRole("list", { name: "Submissions" }),
    ).findAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByText("Visitor 3")).toBeDefined();
    expect(within(rows[0]!).getByText("contact")).toBeDefined();
    expect(within(rows[0]!).getByText("name")).toBeDefined();
    expect(rows[0]!.querySelector("time")?.getAttribute("datetime")).toMatch(/^\d{4}-/);
    expect(within(rows[1]!).getByText("news")).toBeDefined();
    expect(within(rows[2]!).getByText("Visitor 1")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("loads 50 at a time", async () => {
    await show("owner", 60);
    const list = await screen.findByRole("list", { name: "Submissions" });
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(50));
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(60));
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("filters by form when the site has more than one", async () => {
    await show("owner", 4, ["contact", "news"]);
    // The list is drawn anew for each filter, so it is looked up again each time.
    const count = () =>
      within(screen.getByRole("list", { name: "Submissions" })).getAllByRole("listitem").length;
    await waitFor(() => expect(count()).toBe(4));
    fireEvent.click(screen.getByRole("radio", { name: "news" }));
    await waitFor(() => expect(count()).toBe(2));
    expect(
      within(screen.getByRole("list", { name: "Submissions" })).queryByText("contact"),
    ).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "news" }));
    await waitFor(() => expect(count()).toBe(4));
  });

  it.each(["editor", "viewer"] as const)(
    "a forced call as %s gets 403 and shows no data",
    async (role) => {
      await show(role, 2);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toMatch(/Not allowed/);
      expect(screen.queryByRole("list", { name: "Submissions" })).toBeNull();
      expect(screen.queryByText("Visitor 2")).toBeNull();
    },
  );
});

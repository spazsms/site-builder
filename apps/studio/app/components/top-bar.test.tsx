import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TopBar } from "./top-bar";

const show = (me: Parameters<typeof TopBar>[0]["me"]) =>
  render(
    <TooltipProvider>
      <TopBar siteName="Kestrel" pageName="Home" me={me} />
    </TooltipProvider>,
  );

afterEach(cleanup);

describe("TopBar", () => {
  it("shows the breadcrumb, the user's initials and role", () => {
    show({ user: { id: "u1", name: "Maya Reed" }, role: "admin" });
    expect(screen.getByRole("banner").textContent).toContain("Studio");
    expect(screen.getByText("Kestrel")).toBeDefined();
    expect(screen.getByText("Home")).toBeDefined();
    expect(screen.getByText("MR")).toBeDefined();
    expect(screen.getByText("admin")).toBeDefined();
  });

  it("disables what later steps wire up, and labels the icon buttons", () => {
    show(null);
    for (const name of ["Undo", "Redo", "Preview", "Publish"]) {
      expect(screen.getByRole("button", { name })).toHaveProperty("disabled", true);
    }
    expect(screen.queryByText("admin")).toBeNull();
  });
});

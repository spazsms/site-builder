import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EditorLayout } from "./editor-layout";

afterEach(cleanup);

describe("EditorLayout", () => {
  it("renders the top bar and three labelled panes in reading order", () => {
    render(<EditorLayout top={<header>Top</header>} left="L" centre="C" right="R" />);
    const panes = [
      screen.getByRole("navigation", { name: "Pages and sections" }),
      screen.getByRole("main"),
      screen.getByRole("complementary", { name: "Section settings" }),
    ];
    expect(panes.map((pane) => pane.textContent)).toEqual(["L", "EditorC", "R"]);
    // Document order is the order a phone stacks them and a screen reader reads them.
    expect(panes[0]!.compareDocumentPosition(panes[1]!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(panes[1]!.compareDocumentPosition(panes[2]!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import demo from "../../../../templates/demo.json";
import { useEditor } from "./editor-store";
import { useEditorShortcuts } from "./use-editor-shortcuts";
import type { SiteDocument } from "@site-builder/schema";

function Harness() {
  useEditorShortcuts();
  return <input aria-label="field" />;
}

const name = () => useEditor.getState().doc!.site.name;
const edit = (n: string) =>
  useEditor.getState().edit((d) => {
    d.site.name = n;
  });

beforeEach(() => {
  useEditor.getState().setRole("owner");
  useEditor.getState().open(demo as unknown as SiteDocument);
  edit("One");
});
afterEach(cleanup);

describe("useEditorShortcuts", () => {
  it("undoes with Ctrl+Z or Cmd+Z, and redoes with Shift+Ctrl+Z, Cmd+Shift+Z or Ctrl+Y", () => {
    render(<Harness />);
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(name()).toBe("Kestrel");
    fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });
    expect(name()).toBe("One");
    fireEvent.keyDown(document.body, { key: "z", metaKey: true });
    expect(name()).toBe("Kestrel");
    fireEvent.keyDown(document.body, { key: "y", ctrlKey: true });
    expect(name()).toBe("One");
  });

  it("prevents the browser default only when it handles the key", () => {
    render(<Harness />);
    expect(fireEvent.keyDown(document.body, { key: "z", ctrlKey: true })).toBe(false);
    expect(fireEvent.keyDown(document.body, { key: "s", ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(document.body, { key: "z" })).toBe(true);
  });

  it("leaves undo to a focused text field", () => {
    const { getByLabelText } = render(<Harness />);
    fireEvent.keyDown(getByLabelText("field"), { key: "z", ctrlKey: true });
    expect(name()).toBe("One");
  });

  it("stops listening when unmounted", () => {
    render(<Harness />).unmount();
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(name()).toBe("One");
  });
});

// @vitest-environment jsdom
import { SafeUrlSchema } from "@site-builder/schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { describeSchema } from "./describe";
import { FieldForm } from "./form";
import type { Hints } from "./types";

afterEach(cleanup);

// Radix Select and Slider call browser APIs that jsdom lacks.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function setup(schema: z.ZodType, value: unknown, hints?: Hints) {
  const onChange = vi.fn();
  const view = render(
    <FieldForm schema={schema} value={value} hints={hints} onChange={onChange} />,
  );
  return { onChange, ...view };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("describeSchema", () => {
  const schema = z.object({
    title: z.string().min(1).max(80),
    body: z.string().min(1).max(300).optional(),
    href: SafeUrlSchema,
    size: z.number().min(0).max(1).default(0.5),
    side: z.enum(["left", "right"]),
    kind: z.enum(["a", "b", "c", "d"]),
    on: z.boolean().default(true),
    when: z.union([z.string(), z.number()]),
  });

  it("picks a control from the schema", () => {
    const { children } = describeSchema(schema) as Extract<
      ReturnType<typeof describeSchema>,
      { type: "group" }
    >;
    const control = (key: string) => {
      const node = children.find((c) => c.key === key)!;
      return "control" in node ? node.control : node.type;
    };
    expect(control("title")).toBe("text");
    expect(control("body")).toBe("textarea");
    expect(control("href")).toBe("url");
    expect(control("size")).toBe("number");
    expect(control("side")).toBe("toggle");
    expect(control("kind")).toBe("select");
    expect(control("on")).toBe("boolean");
    expect(control("when")).toBe("unsupported");
  });

  it("orders hinted fields first and keeps schema order otherwise", () => {
    const { children } = describeSchema(z.object({ a: z.string(), b: z.string(), c: z.string() }), {
      c: { order: 1 },
    }) as { children: { key: string }[] };
    expect(children.map((c) => c.key)).toEqual(["c", "a", "b"]);
  });
});

describe("text and textarea", () => {
  const schema = z.object({
    title: z.string().min(1).max(10),
    body: z.string().min(1).max(300).optional(),
  });

  it("commits a valid value", () => {
    const { onChange } = setup(schema, { title: "Hi" });
    type("Title", "Hello");
    expect(onChange).toHaveBeenCalledWith({ title: "Hello" }, "title");
  });

  it("refuses an invalid value and shows the error until fixed", () => {
    const { onChange } = setup(schema, { title: "Hi" });
    type("Title", "");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Title").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Required")).toBeTruthy();
    type("Title", "far too long a title");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("At most 10 characters")).toBeTruthy();
    type("Title", "Fine");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Title").getAttribute("aria-invalid")).toBeNull();
  });

  it("removes an optional field that is emptied", () => {
    const { onChange } = setup(schema, { title: "Hi", body: "text" });
    expect(screen.getByLabelText("Body").tagName).toBe("TEXTAREA");
    type("Body", "");
    expect(onChange).toHaveBeenCalledWith({ title: "Hi" }, "body");
  });

  it("follows a change from outside, even over an invalid draft", () => {
    const { rerender } = setup(schema, { title: "Hi" });
    type("Title", "");
    rerender(<FieldForm schema={schema} value={{ title: "Undone" }} onChange={vi.fn()} />);
    expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Undone");
    expect(screen.queryByText("Required")).toBeNull();
  });
});

describe("url", () => {
  const schema = z.object({ link: SafeUrlSchema });

  it("refuses an unsafe URL", () => {
    const { onChange } = setup(schema, { link: "/ok" });
    type("Link", "javascript:alert(1)");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Expected an http(s) or root-relative URL")).toBeTruthy();
    type("Link", "https://example.com");
    expect(onChange).toHaveBeenCalledWith({ link: "https://example.com" }, "link");
  });
});

describe("number and slider", () => {
  const schema = z.object({
    count: z.number().int().min(1).max(5),
    hold: z.number().min(0).max(1),
  });

  it("refuses a number out of range or an empty box", () => {
    const { onChange } = setup(schema, { count: 2, hold: 0.3 });
    type("Count", "9");
    expect(screen.getByText("Must be at most 5")).toBeTruthy();
    type("Count", "");
    expect(screen.getByText("Enter a number")).toBeTruthy();
    type("Count", "1.5");
    expect(onChange).not.toHaveBeenCalled();
    type("Count", "4");
    expect(onChange).toHaveBeenCalledWith({ count: 4, hold: 0.3 }, "count");
  });

  it("draws a slider from a hint and moves it with the keyboard", () => {
    const { onChange } = setup(schema, { count: 2, hold: 0.3 }, { hold: { control: "slider" } });
    const slider = screen.getByRole("slider", { name: "Hold" });
    expect(slider.getAttribute("aria-valuenow")).toBe("0.3");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledTimes(1);
    const [next] = onChange.mock.calls[0] as [{ hold: number }];
    expect(next.hold).toBeCloseTo(0.31);
  });
});

describe("slider exact value", () => {
  const schema = z.object({ turn: z.number().min(-720).max(720) });

  it("types a value the slider's steps cannot reach, and refuses one out of range", () => {
    const { onChange } = setup(schema, { turn: 0 }, { turn: { control: "slider" } });
    const box = screen.getByLabelText("Turn, exact value");
    fireEvent.change(box, { target: { value: "140" } });
    expect(onChange).toHaveBeenCalledWith({ turn: 140 }, "turn");
    fireEvent.change(box, { target: { value: "900" } });
    expect(screen.getByText("Must be at most 720")).toBeTruthy();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe("enum, switch, colour and asset", () => {
  const schema = z.object({
    side: z.enum(["left", "right"]),
    kind: z.enum(["a", "b", "c", "d"]),
    on: z.boolean().default(true),
    tint: z.string().regex(/^#[0-9a-f]{6}$/i, "Use a hex colour such as #2563eb"),
    asset: z.string().min(1).max(100),
  });
  const value = { side: "left", kind: "a", on: true, tint: "#2563eb", asset: "kestrel" };
  const hints: Hints = { tint: { control: "colour" }, asset: { control: "asset" } };

  it("toggles a small enum and keeps one pressed", () => {
    const { onChange } = setup(schema, value, hints);
    fireEvent.click(screen.getByRole("radio", { name: "Right" }));
    expect(onChange).toHaveBeenCalledWith({ ...value, side: "right" }, "side");
    onChange.mockClear();
    fireEvent.click(screen.getByRole("radio", { name: "Left" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("selects from a larger enum", () => {
    const { onChange } = setup(schema, value, hints);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Kind" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "C" }));
    expect(onChange).toHaveBeenCalledWith({ ...value, kind: "c" }, "kind");
  });

  it("flips a switch, writing a default-valued field only when changed", () => {
    const { onChange } = setup(schema, { ...value, on: undefined }, hints);
    const toggle = screen.getByRole("switch", { name: "On" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith({ ...value, on: false }, "on");
  });

  it("checks a colour from the text box and the swatch", () => {
    const { onChange } = setup(schema, value, hints);
    type("Tint", "blue");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Use a hex colour such as #2563eb")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tint swatch"), { target: { value: "#ff0000" } });
    expect(onChange).toHaveBeenCalledWith({ ...value, tint: "#ff0000" }, "tint");
  });

  it("draws an asset field with the supplied picker and sets the id it picks", () => {
    const onChange = vi.fn();
    render(
      <FieldForm
        schema={z.object({ asset: z.string().min(1).max(100) })}
        value={{ asset: "kestrel" }}
        hints={{ asset: { control: "asset", assetKind: "model" } }}
        renderAsset={({ kind, value, onChange: pick }) => (
          <button onClick={() => pick("other")}>
            {kind} {value}
          </button>
        )}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "model kestrel" }));
    expect(onChange).toHaveBeenCalledWith({ asset: "other" }, "asset");
  });

  it("takes an asset id", () => {
    const { onChange } = setup(schema, value, hints);
    type("Asset", "");
    expect(onChange).not.toHaveBeenCalled();
    type("Asset", "poster");
    expect(onChange).toHaveBeenCalledWith({ ...value, asset: "poster" }, "asset");
  });
});

describe("groups and tuples", () => {
  const schema = z.object({
    model: z.object({ assetId: z.string().min(1) }).optional(),
    fallbacks: z.object({ poster: z.boolean().default(true) }).default({ poster: true }),
    target: z.tuple([z.number(), z.number(), z.number().max(10)]),
  });

  it("removes an optional group that is cleared, and shows defaults of a missing one", () => {
    const { onChange } = setup(schema, { model: { assetId: "a" }, target: [0, 0, 0] });
    expect(screen.getByRole("switch", { name: "Poster" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    type("Asset id", "");
    expect(onChange).toHaveBeenCalledWith({ target: [0, 0, 0] }, "model.assetId");
  });

  it("edits one coordinate and refuses a bad one", () => {
    const { onChange } = setup(schema, { target: [1, 2, 3] });
    type("z", "11");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Must be at most 10")).toBeTruthy();
    type("x", "5");
    expect(onChange).not.toHaveBeenCalled();
    type("z", "9");
    expect(onChange).toHaveBeenCalledWith({ target: [5, 2, 9] }, "target");
  });
});

describe("lists", () => {
  const schema = z.object({
    items: z
      .array(z.object({ title: z.string().min(1).max(20), count: z.number().min(0).default(0) }))
      .max(3)
      .default([]),
    tags: z.array(z.string().min(1)).default([]),
  });
  const value = {
    items: [
      { title: "One", count: 1 },
      { title: "Two", count: 2 },
    ],
  };

  it("adds an entry, keeping it out of the document until it is valid", () => {
    const { onChange } = setup(schema, value);
    fireEvent.click(screen.getAllByRole("button", { name: "Add item" })[0]!);
    expect(onChange).not.toHaveBeenCalled();
    const titles = screen.getAllByLabelText("Title");
    expect(titles).toHaveLength(3);
    expect(screen.getByText("Required")).toBeTruthy();
    fireEvent.change(titles[2]!, { target: { value: "Three" } });
    expect(onChange).toHaveBeenCalledWith(
      { items: [...value.items, { title: "Three", count: 0 }] },
      "items.title",
    );
  });

  it("stops adding at the maximum", () => {
    setup(schema, { items: [...value.items, { title: "Three", count: 3 }] });
    expect(
      (screen.getAllByRole("button", { name: "Add item" })[0] as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("removes an entry", () => {
    const { onChange } = setup(schema, value);
    fireEvent.click(screen.getByRole("button", { name: "Remove Item 1" }));
    expect(onChange).toHaveBeenCalledWith({ items: [{ title: "Two", count: 2 }] }, "items");
  });

  it("reorders entries with the buttons", () => {
    const { onChange } = setup(schema, value);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Move Item 1 up" }).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Move Item 1 down" }));
    expect(onChange).toHaveBeenCalledWith({ items: [value.items[1], value.items[0]] }, "items");
  });

  it("edits a list of plain strings", () => {
    const { onChange } = setup(schema, { items: [], tags: ["a"] });
    type("Tag 1", "b");
    expect(onChange).toHaveBeenCalledWith({ items: [], tags: ["b"] }, "tags");
    type("Tag 1", "");
    expect(screen.getByText("Required")).toBeTruthy();
  });
});

describe("tabs", () => {
  it("sorts fields into the tabs their hints name and marks a tab with an error", () => {
    const schema = z.object({
      title: z.string().min(1),
      smoothing: z.enum(["low", "high"]).default("low"),
    });
    setup(schema, { title: "" }, { smoothing: { tab: "scene" } });
    expect(screen.getByRole("tab", { name: /Content/ }).textContent).toContain("has errors");
    expect(screen.getByRole("tab", { name: "Scene" }).textContent).not.toContain("has errors");
    expect(screen.queryByRole("tab", { name: "Style" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Low" })).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Scene" }));
    expect(screen.getByRole("radio", { name: "Low" })).toBeTruthy();
  });
});

describe("bare form", () => {
  it("draws the fields with no tab strip", () => {
    const onChange = vi.fn();
    render(
      <FieldForm
        schema={z.object({ name: z.string().min(1) })}
        value={{ name: "a" }}
        bare
        onChange={onChange}
      />,
    );
    expect(screen.queryByRole("tablist")).toBeNull();
    type("Name", "b");
    expect(onChange).toHaveBeenCalledWith({ name: "b" }, "name");
  });
});

describe("FieldForm disabled", () => {
  const schema = z.object({
    title: z.string().min(1).max(80),
    on: z.boolean().default(true),
    size: z.number().min(0).max(10),
  });
  const value = { title: "Hello", on: true, size: 4 };
  const hints: Hints = { size: { control: "slider" } };

  it("shows the values, disables every control and never calls onChange", () => {
    const onChange = vi.fn();
    render(<FieldForm disabled schema={schema} value={value} hints={hints} onChange={onChange} />);
    const title = screen.getByLabelText<HTMLInputElement>("Title");
    expect(title.value).toBe("Hello");
    // A fieldset disables its controls without setting their `disabled` property.
    expect(title.matches(":disabled")).toBe(true);
    expect(screen.getByRole("switch", { name: "On" }).matches(":disabled")).toBe(true);
    expect(screen.getByRole("slider", { name: "Size" }).hasAttribute("data-disabled")).toBe(true);
    fireEvent.change(title, { target: { value: "Changed" } });
    fireEvent.click(screen.getByRole("switch", { name: "On" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

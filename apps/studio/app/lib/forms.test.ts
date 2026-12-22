import { migrate } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import { canvasSite } from "../../../../packages/schema/testing/canvas";
import demo from "../../../../templates/demo.json";
import { formIdsOf } from "./forms";

describe("formIdsOf", () => {
  it("lists the demo's one form", () => {
    expect(formIdsOf(migrate(demo))).toEqual(["contact"]);
  });

  it("lists each form once, in page order, and reads a missing id as the default", () => {
    const doc = migrate(demo);
    const [home, specs] = doc.pages;
    home!.sections.push(
      { id: "a", type: "form.contact", props: { formId: "news" } },
      { id: "b", type: "form.contact", props: {} },
    );
    specs!.sections.push({ id: "c", type: "form.contact", props: { formId: "news" } });
    expect(formIdsOf(doc)).toEqual(["contact", "news"]);
  });

  it("lists a shape that holds a field, on a page or in a modal, by the shape's id", () => {
    // The fixture's modal has one shape with an email field and a button that sends it.
    expect(formIdsOf(canvasSite())).toEqual(["signup"]);
    const doc = canvasSite();
    doc.pages[0]!.canvas!.shapes[0]!.items.push({
      ...doc.modals[0]!.frame.shapes[0]!.items[0]!,
      id: "second-email",
    });
    expect(formIdsOf(doc)).toEqual(["headline", "signup"]);
  });

  it("does not list a shape with no field", () => {
    const doc = canvasSite();
    doc.modals[0]!.frame.shapes[0]!.items = doc.modals[0]!.frame.shapes[0]!.items.filter(
      (item) => item.type !== "field",
    );
    expect(formIdsOf(doc)).toEqual([]);
  });
});

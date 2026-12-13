import { migrate } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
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
});

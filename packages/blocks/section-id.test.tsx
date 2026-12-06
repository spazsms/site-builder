import { migrate } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import demo from "../../templates/demo.json";
import { blocks } from "./index";
import { renderDemo } from "./render-demo";

const demoTypes = new Set(
  migrate(demo).pages.flatMap((page) => page.sections.map((section) => section.type)),
);

// The studio preview finds a section by data-section-id to outline it and to select it on click.
describe("data-section-id", () => {
  it.each(blocks.filter((block) => demoTypes.has(block.type)).map((block) => block.type))(
    "%s carries its section id on its root element",
    (type) => {
      const html = renderDemo(type);
      expect(html).toMatch(/data-section-id="[^"]+"/);
    },
  );
});

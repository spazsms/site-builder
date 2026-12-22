import { describe, expect, it } from "vitest";
import {
  buttonItem,
  canvasSite,
  imageItem,
  shape,
  textItem,
} from "../../../../packages/schema/testing/canvas";
import { publishChecks } from "./publish-checks";

const site = () => canvasSite();
const home = (doc: ReturnType<typeof site>) => doc.pages[0]!.canvas!;

describe("publishChecks", () => {
  it("finds nothing wrong in the sample site", () => {
    expect(publishChecks(site())).toEqual({
      deadButtons: 0,
      unusedModals: 0,
      emptyItems: 0,
      drafts: 0,
    });
  });

  it("counts a button with no action, a button that opens a modal that is gone, and one never connected", () => {
    const doc = site();
    home(doc).shapes.push(
      shape("dead", [
        buttonItem("a", { type: "none" }),
        buttonItem("b", { type: "modal", modalId: "gone" }),
        buttonItem("c", { type: "page", pageId: "not-connected" }),
        buttonItem("d", { type: "link", href: "https://example.com" }),
        textItem("plain", "A text with no action is fine"),
      ]),
    );
    expect(publishChecks(doc).deadButtons).toBe(3);
  });

  it("counts a form button in a shape with no field, and a link to a shape that is gone", () => {
    const doc = site();
    home(doc).shapes.push(
      shape("lonely", [
        buttonItem("send", { type: "form" }),
        buttonItem("jump", { type: "shape", shapeId: "gone" }),
      ]),
    );
    expect(publishChecks(doc).deadButtons).toBe(2);
  });

  it("counts a modal that nothing opens, and not one a button opens", () => {
    const doc = site();
    expect(publishChecks(doc).unusedModals).toBe(0);
    doc.modals.push({ id: "spare", name: "Spare", frame: { w: 480, h: 336, shapes: [] } });
    expect(publishChecks(doc).unusedModals).toBe(1);
  });

  it("counts media with no file or a file that is gone, and leaves them out of the dead buttons", () => {
    const doc = site();
    home(doc).shapes.push(
      shape("pictures", [imageItem("empty", null), imageItem("gone", "ast_missing")]),
    );
    expect(publishChecks(doc)).toMatchObject({ emptyItems: 2, deadButtons: 0 });
  });

  it("counts a shape beside the page as one draft, and ignores the buttons inside it", () => {
    const doc = site();
    home(doc).shapes.push(shape("aside", [buttonItem("x", { type: "none" })], { x: 5000 }));
    expect(publishChecks(doc)).toMatchObject({ drafts: 1, deadButtons: 0 });
  });

  it("counts a shape below a modal's bottom edge as a draft, but not one below a page's", () => {
    const doc = site();
    home(doc).shapes.push(shape("low", [textItem("t", "Low")], { y: 5000 }));
    doc.modals[0]!.frame.shapes.push(shape("low", [textItem("t", "Low")], { y: 5000 }));
    expect(publishChecks(doc).drafts).toBe(1);
  });

  it("reads a v1 site as clean", () => {
    const doc = site();
    doc.pages = doc.pages.map((page) => ({ ...page, canvas: undefined }));
    doc.modals = [];
    expect(publishChecks(doc)).toEqual({
      deadButtons: 0,
      unusedModals: 0,
      emptyItems: 0,
      drafts: 0,
    });
  });
});

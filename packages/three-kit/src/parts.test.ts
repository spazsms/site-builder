import {
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { normalizeModel } from "./normalize.ts";
import { explodable, tintable } from "./parts.ts";

const material = (name: string, color = "#808080") => new MeshStandardMaterial({ name, color });

/** A body with a lid, a knob on the lid and a core at its middle, wrapped as a loaded model is. */
function fixture() {
  const scene = new Group();
  const part = (size: [number, number, number], at: [number, number, number]) => {
    const mesh = new Mesh(new BoxGeometry(...size), material("body"));
    mesh.position.set(...at);
    scene.add(mesh);
    return mesh;
  };
  part([4, 2, 4], [0, 0, 0]);
  part([4, 0.5, 4], [0, 1.1, 0]);
  part([1, 1, 1], [0.2, 1.5, 0]);
  part([1, 1, 1], [0, 0, 0]); // shares the body's middle
  return normalizeModel(scene);
}

const boxes = (model: Group) => {
  model.updateMatrixWorld(true);
  return model.children[0]!.children.map((part) => new Box3().setFromObject(part));
};

describe("explodable", () => {
  it("has every part in its own place at 0", () => {
    const model = fixture();
    const before = model.children[0]!.children.map((part) => part.position.clone());
    const apart = explodable(model);
    apart.at(1);
    expect(apart.at(0)).toBe(1);
    model.children[0]!.children.forEach((part, index) => {
      expect(part.position.distanceTo(before[index]!)).toBeCloseTo(0);
    });
  });

  it("has no two parts overlapping at 1", () => {
    const model = fixture();
    const apart = explodable(model);
    expect(apart.count).toBe(4);
    apart.at(1);
    const placed = boxes(model);
    for (const [i, a] of placed.entries()) {
      for (const b of placed.slice(i + 1)) expect(a.intersectsBox(b)).toBe(false);
    }
  });

  it("asks for a smaller drawing as the parts spread, so none leaves the picture", () => {
    const model = fixture();
    const apart = explodable(model);
    const scale = apart.at(1);
    const spread = boxes(model).reduce((all, box) => all.union(box), new Box3());
    const half = spread.getSize(new Vector3()).length() / 2;
    expect(scale).toBeLessThan(1);
    expect(half * scale).toBeLessThanOrEqual(2.01);
  });

  it("counts a model of one mesh as one part, which does not move", () => {
    const model = normalizeModel(new Mesh(new SphereGeometry(1), material("shell")));
    const apart = explodable(model);
    expect(apart.count).toBe(1);
    expect(apart.at(1)).toBe(1);
  });
});

describe("tintable", () => {
  const colors = (model: Group) => {
    const found: Record<string, string> = {};
    model.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const { name, color } = object.material as MeshStandardMaterial;
      found[name] = `#${color.getHexString()}`;
    });
    return found;
  };
  const two = (first: string, second: string) =>
    normalizeModel(
      new Group().add(
        new Mesh(new SphereGeometry(1, 32, 16), material(first)),
        new Mesh(new BoxGeometry(1, 1, 1), material(second)),
      ),
    );

  it("tints the materials named tint, and gives their colour back", () => {
    const model = two("shell", "Tint trim");
    const tint = tintable(model);
    tint("#ff0000");
    expect(colors(model)).toEqual({ shell: "#808080", "Tint trim": "#ff0000" });
    tint(null);
    expect(colors(model)["Tint trim"]).toBe("#808080");
  });

  it("else tints the material that covers the most triangles", () => {
    const model = two("shell", "trim");
    tintable(model)("#ff0000");
    expect(colors(model)).toEqual({ shell: "#ff0000", trim: "#808080" });
  });
});

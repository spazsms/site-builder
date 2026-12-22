import { describe, expect, it } from "vitest";
import { checkFields, type FormField } from "./use-form";

const fields: FormField[] = [{ name: "email", label: "Email", type: "email", required: true }];
const check = (email: string) => checkFields(fields, { email }).email;

describe("checkFields email", () => {
  it("accepts an address with a dotted domain", () => {
    expect(check("a.b@mail.example.com")).toBeUndefined();
  });

  it("rejects a domain without a dot or with an empty label", () => {
    for (const email of ["a@b", "a@.com", "a@b..com", "a@b.com."]) {
      expect(check(email), email).toBeDefined();
    }
  });

  it("answers a long run of dots quickly", () => {
    const started = performance.now();
    expect(check(`!@!.${"!.".repeat(20000)}@`)).toBeDefined();
    expect(performance.now() - started).toBeLessThan(100);
  });
});

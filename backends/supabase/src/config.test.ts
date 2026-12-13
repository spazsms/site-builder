import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The local stack's auth settings are what `supabase config push` sends to a hosted project.
const config = readFileSync(new URL("../supabase/config.jsonc", import.meta.url), "utf8");
const setting = (key: string) => new RegExp(`"${key}":\\s*("[^"]*"|[\\w.]+)`).exec(config)?.[1];

describe("auth settings", () => {
  it("asks for a password of 12 characters or more with mixed character types", () => {
    expect(Number(setting("minimum_password_length"))).toBeGreaterThanOrEqual(12);
    expect(setting("password_requirements")).toBe('"lower_upper_letters_digits"');
  });

  it("keeps anonymous sign-ins off", () => {
    expect(setting("enable_anonymous_sign_ins")).toBe("false");
  });
});

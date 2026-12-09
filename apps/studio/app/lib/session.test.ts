import type { Member } from "@site-builder/sdk";
import { createQueryClient } from "@site-builder/sdk/react";
import type { SiteDocument } from "@site-builder/schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import blank from "../../../../templates/blank.json";
import { useEditor } from "./editor-store";
import { openFor, signIn, signOut } from "./session";

const state = vi.hoisted(() => ({ me: null as Member | null }));
vi.mock("./data", () => ({
  auth: { signIn: vi.fn(() => Promise.resolve()), signOut: vi.fn(() => Promise.resolve()) },
  provider: { me: () => Promise.resolve(state.me) },
  queryClient: createQueryClient(),
}));

const member = (id: string): Member => ({ user: { id, name: id }, role: "owner" });
const doc = blank as SiteDocument;

describe("session", () => {
  beforeEach(async () => {
    await signOut();
    openFor("alice", doc);
  });

  it("keeps the open document when the same user signs in again", async () => {
    state.me = member("alice");
    await signIn("alice@example.com", "pw");
    expect(useEditor.getState().doc).toBe(doc);
  });

  it("drops it when another user signs in, so their save cannot carry someone else's edits", async () => {
    state.me = member("bob");
    await signIn("bob@example.com", "pw");
    expect(useEditor.getState().doc).toBeNull();
  });

  it("drops it on sign-out", async () => {
    await signOut();
    expect(useEditor.getState().doc).toBeNull();
  });
});

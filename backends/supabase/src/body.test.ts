import { describe, expect, it } from "vitest";
import { readJson } from "./functions/body";

const post = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request("http://edge/f", { method: "POST", body, headers });

describe("readJson", () => {
  it("reads a body under the limit", async () => {
    await expect(readJson(post('{"a":1}'), 100)).resolves.toEqual({ a: 1 });
  });

  it("refuses a declared length over the limit before reading", async () => {
    const req = post("{}", { "content-length": "101" });
    await expect(readJson(req, 100)).rejects.toMatchObject({ status: 413 });
  });

  it("refuses a body that passes the limit with no honest length", async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode("x".repeat(20)));
        if (++sent === 10) controller.close();
      },
    });
    const req = new Request("http://edge/f", { method: "POST", body, duplex: "half" } as never);
    await expect(readJson(req, 100)).rejects.toMatchObject({ status: 413 });
  });

  it("refuses text that is not JSON with 422", async () => {
    await expect(readJson(post("not json"), 100)).rejects.toMatchObject({ status: 422 });
  });
});

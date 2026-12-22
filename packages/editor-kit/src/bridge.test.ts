import { describe, expect, it, vi } from "vitest";
import demo from "../../../templates/demo.json";
import { connectHost, connectPreview, createBridge } from "./index";
import type { BridgeWindow, HostMessage, PeerWindow, PreviewMessage } from "./index";
import { PreviewEnvelopeSchema } from "./messages";

const STUDIO = "http://localhost:3001";
const PREVIEW = "http://localhost:3000";

type Event = { data: unknown; origin: string; source: unknown };

/** A stand-in for a browser window: it only collects `message` listeners. */
class FakeWindow implements BridgeWindow {
  listeners = new Set<(event: Event) => void>();
  parent: PeerWindow = this as unknown as PeerWindow;
  addEventListener(_type: "message", listener: (event: Event) => void) {
    this.listeners.add(listener);
  }
  removeEventListener(_type: "message", listener: (event: Event) => void) {
    this.listeners.delete(listener);
  }
  receive(event: Event) {
    for (const listener of this.listeners) listener(event);
  }
}

function pair() {
  const studio = new FakeWindow();
  const preview = new FakeWindow();
  // `previewHandle` is how the studio sees the preview window: the target of its posts and the
  // `source` of the preview's messages. `studioHandle` is the same the other way round.
  const posts = { toPreview: [] as [unknown, string][], toStudio: [] as [unknown, string][] };
  const previewHandle: PeerWindow = {
    postMessage(data, origin) {
      posts.toPreview.push([data, origin]);
      // Like a browser, deliver only if the target origin matches.
      if (origin === PREVIEW) preview.receive({ data, origin: STUDIO, source: studioHandle });
    },
  };
  const studioHandle: PeerWindow = {
    postMessage(data, origin) {
      posts.toStudio.push([data, origin]);
      if (origin === STUDIO) studio.receive({ data, origin: PREVIEW, source: previewHandle });
    },
  };
  preview.parent = studioHandle;

  const atStudio = vi.fn<(m: PreviewMessage) => void>();
  const atPreview = vi.fn<(m: HostMessage) => void>();
  const host = connectHost({
    window: studio,
    iframe: () => ({ contentWindow: previewHandle }) as unknown as HTMLIFrameElement,
    previewOrigin: PREVIEW,
    onMessage: atStudio,
  });
  const guest = connectPreview({ window: preview, hostOrigin: STUDIO, onMessage: atPreview });
  return { studio, preview, studioHandle, previewHandle, posts, atStudio, atPreview, host, guest };
}

const envelope = (message: unknown) => ({ channel: "site-builder", message });

describe("bridge", () => {
  it("round trips every message in both directions", () => {
    const t = pair();
    const sent: HostMessage[] = [
      { type: "doc", doc: demo as never },
      { type: "page", pageId: "home" },
      { type: "select", sectionId: "hero" },
      { type: "scrollTo", sectionId: "hero", progress: 0.5 },
      { type: "flags", reducedMotion: true, noWebgl: false },
      { type: "orbit", sectionId: null },
      { type: "capture", sectionId: "orbit" },
      { type: "capturePoster", sectionId: "orbit" },
      { type: "play", on: true },
    ];
    for (const message of sent) t.host.send(message);
    expect(t.atPreview.mock.calls.map(([m]) => m)).toEqual(sent);

    t.guest.send({ type: "ready" });
    t.guest.send({ type: "select", sectionId: "nav" });
    t.guest.send({ type: "scroll", sectionId: "orbit", progress: 0.25 });
    const camera = {
      az: 12,
      polar: 96,
      radius: 5.4,
      target: [0, -0.2, 0.4] as [number, number, number],
      position: [1, 2, 3] as [number, number, number],
      u: 0.5,
    };
    t.guest.send({ type: "camera", sectionId: "orbit", camera });
    const image = new Blob(["x"], { type: "image/webp" });
    t.guest.send({ type: "poster", sectionId: "orbit", image });
    t.guest.send({ type: "poster", sectionId: "orbit", image: null });
    expect(t.atStudio.mock.calls.map(([m]) => m)).toEqual([
      { type: "ready" },
      { type: "select", sectionId: "nav" },
      { type: "scroll", sectionId: "orbit", progress: 0.25 },
      { type: "camera", sectionId: "orbit", camera },
      { type: "poster", sectionId: "orbit", image },
      { type: "poster", sectionId: "orbit", image: null },
    ]);
  });

  it("posts to the exact peer origin, never *", () => {
    const t = pair();
    t.host.send({ type: "select", sectionId: null });
    t.guest.send({ type: "ready" });
    expect(t.posts.toPreview.map(([, origin]) => origin)).toEqual([PREVIEW]);
    expect(t.posts.toStudio.map(([, origin]) => origin)).toEqual([STUDIO]);
  });

  it("drops a message from the wrong origin, even from the right window", () => {
    const t = pair();
    t.studio.receive({
      data: envelope({ type: "ready" }),
      origin: "https://evil.example",
      source: t.previewHandle,
    });
    expect(t.atStudio).not.toHaveBeenCalled();
  });

  it("drops a message from the right origin but another window", () => {
    const t = pair();
    t.studio.receive({
      data: envelope({ type: "ready" }),
      origin: PREVIEW,
      source: { postMessage: () => {} },
    });
    expect(t.atStudio).not.toHaveBeenCalled();
  });

  it("drops bad messages and still accepts a good one afterwards", () => {
    const t = pair();
    const forge = (data: unknown) =>
      t.preview.receive({ data, origin: STUDIO, source: t.studioHandle });
    forge(envelope({ type: "nope" }));
    forge(envelope({ type: "scrollTo", sectionId: "hero", progress: 2 }));
    forge(envelope({ type: "doc", doc: { ...demo, pages: [] } }));
    forge(envelope({ type: "select", sectionId: "" }));
    forge(envelope({ type: "play", on: "yes" }));
    forge(envelope({ type: "play" }));
    forge({ message: { type: "select", sectionId: "a" } }); // no channel
    forge({ channel: "other", message: { type: "select", sectionId: "a" } });
    forge("select");
    forge(null);
    expect(t.atPreview).not.toHaveBeenCalled();

    forge(envelope({ type: "select", sectionId: "a" }));
    expect(t.atPreview).toHaveBeenCalledTimes(1);
  });

  it("drops a scroll report that is out of range", () => {
    const t = pair();
    t.studio.receive({
      data: envelope({ type: "scroll", sectionId: "orbit", progress: 1.5 }),
      origin: PREVIEW,
      source: t.previewHandle,
    });
    expect(t.atStudio).not.toHaveBeenCalled();
  });

  it("drops a poster whose image is not a Blob", () => {
    const t = pair();
    t.studio.receive({
      data: envelope({ type: "poster", sectionId: "orbit", image: "data:image/webp;base64,AAAA" }),
      origin: PREVIEW,
      source: t.previewHandle,
    });
    expect(t.atStudio).not.toHaveBeenCalled();
  });

  it("drops a camera that is outside the station limits", () => {
    const t = pair();
    t.studio.receive({
      data: envelope({
        type: "camera",
        sectionId: "orbit",
        camera: { az: 0, polar: 200, radius: 5, target: [0, 0, 0], position: [0, 0, 5] },
      }),
      origin: PREVIEW,
      source: t.previewHandle,
    });
    expect(t.atStudio).not.toHaveBeenCalled();
  });

  it("stops listening after close()", () => {
    const t = pair();
    t.guest.close();
    t.host.send({ type: "select", sectionId: "a" });
    expect(t.atPreview).not.toHaveBeenCalled();
  });

  it("send does nothing while there is no peer", () => {
    const bridge = createBridge<PreviewMessage, HostMessage>({
      envelope: PreviewEnvelopeSchema,
      window: new FakeWindow(),
      peer: () => null,
      peerOrigin: PREVIEW,
      onMessage: () => {},
    });
    expect(() => bridge.send({ type: "select", sectionId: null })).not.toThrow();
  });

  it("refuses a wildcard or malformed peer origin", () => {
    for (const peerOrigin of ["*", "null", "localhost:3000", "http://localhost:3000/"]) {
      expect(() =>
        createBridge({
          envelope: PreviewEnvelopeSchema,
          window: new FakeWindow(),
          peer: () => null,
          peerOrigin,
          onMessage: () => {},
        }),
      ).toThrow(/exact origin/);
    }
  });
});

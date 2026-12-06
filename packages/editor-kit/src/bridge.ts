import type { z } from "zod";
import { CHANNEL, HostEnvelopeSchema, PreviewEnvelopeSchema } from "./messages";
import type { HostMessage, PreviewMessage } from "./messages";

/** The part of `Window` the bridge listens on. */
export interface BridgeWindow {
  addEventListener(
    type: "message",
    listener: (event: { data: unknown; origin: string; source: unknown }) => void,
  ): void;
  removeEventListener(
    type: "message",
    listener: (event: { data: unknown; origin: string; source: unknown }) => void,
  ): void;
}

/** The part of `Window` the bridge posts to. */
export interface PeerWindow {
  postMessage(message: unknown, targetOrigin: string): void;
}

export interface Bridge<Out> {
  send(message: Out): void;
  close(): void;
}

/**
 * One end of the studio/preview link. A message is handed over only if it came from the peer
 * window, from the expected origin, in the envelope, and passes `envelope`. Anything else is dropped.
 */
export function createBridge<In, Out>(options: {
  /** Schema of the full envelope the peer sends. */
  envelope: z.ZodType<{ message: In }>;
  window: BridgeWindow;
  peer: () => PeerWindow | null;
  /** The peer's exact origin, such as `http://localhost:3000`. Never `*`. */
  peerOrigin: string;
  onMessage: (message: In) => void;
}): Bridge<Out> {
  if (
    !URL.canParse(options.peerOrigin) ||
    new URL(options.peerOrigin).origin !== options.peerOrigin
  ) {
    throw new Error(`peerOrigin must be an exact origin, got ${options.peerOrigin}`);
  }
  const listener = (event: { data: unknown; origin: string; source: unknown }) => {
    if (event.origin !== options.peerOrigin || event.source !== options.peer()) return;
    const parsed = options.envelope.safeParse(event.data);
    if (parsed.success) options.onMessage(parsed.data.message);
  };
  options.window.addEventListener("message", listener);
  return {
    send: (message) =>
      options.peer()?.postMessage({ channel: CHANNEL, message }, options.peerOrigin),
    close: () => options.window.removeEventListener("message", listener),
  };
}

/** Studio side: talks to the preview iframe. */
export function connectHost(options: {
  iframe: () => HTMLIFrameElement | null;
  previewOrigin: string;
  onMessage: (message: PreviewMessage) => void;
  window?: BridgeWindow;
}): Bridge<HostMessage> {
  return createBridge<PreviewMessage, HostMessage>({
    envelope: PreviewEnvelopeSchema,
    window: options.window ?? window,
    peer: () => options.iframe()?.contentWindow ?? null,
    peerOrigin: options.previewOrigin,
    onMessage: options.onMessage,
  });
}

/** Preview side: talks to the studio that embeds it. */
export function connectPreview(options: {
  hostOrigin: string;
  onMessage: (message: HostMessage) => void;
  window?: BridgeWindow & { parent: PeerWindow };
}): Bridge<PreviewMessage> {
  const self = options.window ?? window;
  return createBridge<HostMessage, PreviewMessage>({
    envelope: HostEnvelopeSchema,
    window: self,
    // Opened on its own (no parent), the preview has nobody to talk to.
    peer: () => (self.parent === self ? null : self.parent),
    peerOrigin: options.hostOrigin,
    onMessage: options.onMessage,
  });
}

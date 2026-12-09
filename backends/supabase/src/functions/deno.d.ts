// The parts of the Deno runtime the edge functions use (they are bundled and run there, not in Node).
declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): void;
  env: { get(name: string): string | undefined };
};

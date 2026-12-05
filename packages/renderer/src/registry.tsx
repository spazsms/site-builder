import type { ComponentType, ReactElement } from "react";
import type { z } from "zod";

export interface BlockProps<P> {
  /** The section id, for the block's root element. */
  id: string;
  props: P;
}

export interface BlockDefinition<P> {
  /** The section type this block renders, such as `scene.orbit`. */
  type: string;
  schema: z.ZodType<P>;
  component: ComponentType<BlockProps<P>>;
  /** Page chrome such as a header or footer: rendered outside `<main>` at the page's edges. */
  outsideMain?: boolean;
}

export interface RegisteredBlock {
  type: string;
  schema: z.ZodType;
  outsideMain: boolean;
  /** Validates the raw section props, then returns the element or the validation error. */
  resolve(id: string, props: unknown): { element: ReactElement } | { error: string };
}

export type BlockRegistry = ReadonlyMap<string, RegisteredBlock>;

/** Ties a component's props to its Zod schema, so blocks with different props fit one registry. */
export function defineBlock<P>({
  type,
  schema,
  component: Component,
  outsideMain = false,
}: BlockDefinition<P>): RegisteredBlock {
  return {
    type,
    schema,
    outsideMain,
    resolve(id, props) {
      const result = schema.safeParse(props);
      return result.success
        ? { element: <Component id={id} props={result.data} /> }
        : { error: result.error.message };
    },
  };
}

export function createRegistry(blocks: readonly RegisteredBlock[]): BlockRegistry {
  const registry = new Map<string, RegisteredBlock>();
  for (const block of blocks) {
    if (registry.has(block.type)) throw new Error(`Block ${block.type} is registered twice`);
    registry.set(block.type, block);
  }
  return registry;
}

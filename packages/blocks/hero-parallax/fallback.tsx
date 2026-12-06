import type { BlockProps } from "@site-builder/renderer";
import { Scene } from "./scene";
import type { Props } from "./schema";

/** A still hero of normal height. */
export function Fallback({ id, props }: BlockProps<Props>) {
  return (
    <section
      id={id}
      data-section-id={id}
      className="relative flex min-h-[70svh] items-center overflow-hidden"
    >
      <div className="w-full">
        <Scene props={props} amount={0} />
      </div>
    </section>
  );
}

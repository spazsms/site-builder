import { buttonVariants } from "@site-builder/ui/components/button";
import type { z } from "zod";
import type { LinkSchema } from "./link";

/** Call-to-action links styled as buttons. The first is the primary one. */
export function Actions({
  actions,
  className = "",
}: {
  actions: z.infer<typeof LinkSchema>[];
  className?: string;
}) {
  if (actions.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      {actions.map((action, index) => (
        <a
          key={index}
          href={action.href}
          className={buttonVariants({ variant: index === 0 ? "default" : "outline", size: "lg" })}
        >
          {action.label}
        </a>
      ))}
    </div>
  );
}

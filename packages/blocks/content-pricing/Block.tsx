import type { BlockProps } from "@site-builder/renderer";
import { buttonVariants } from "@site-builder/ui/components/button";
import { Section } from "../section";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  return (
    <Section id={id} heading={props.heading} intro={props.intro}>
      {props.plans.length > 0 && (
        <ul className="mt-10 grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
          {props.plans.map((plan, index) => (
            <li
              key={index}
              className={`flex flex-col rounded-xl border p-6 ${plan.badge ? "border-primary" : ""}`}
            >
              <h3 className="font-heading text-lg font-semibold">{plan.name}</h3>
              {plan.badge && <p className="text-sm font-medium text-primary">{plan.badge}</p>}
              <p className="mt-4 font-heading text-4xl font-bold">{plan.price}</p>
              {plan.description && (
                <p className="mt-2 text-sm text-muted-foreground">{plan.description}</p>
              )}
              {plan.features.length > 0 && (
                <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
                  {plan.features.map((feature, featureIndex) => (
                    <li key={featureIndex}>{feature}</li>
                  ))}
                </ul>
              )}
              {plan.action && (
                <div className="mt-auto pt-6">
                  <a
                    href={plan.action.href}
                    className={buttonVariants({
                      variant: plan.badge ? "default" : "outline",
                      className: "w-full",
                    })}
                  >
                    {plan.action.label}
                    <span className="sr-only">: {plan.name}</span>
                  </a>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {props.note && <p className="mt-4 text-sm text-muted-foreground">{props.note}</p>}
    </Section>
  );
}

import { maxLengthOf, useForm } from "@site-builder/renderer";
import type { BlockProps } from "@site-builder/renderer";
import { Button } from "@site-builder/ui/components/button";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { Textarea } from "@site-builder/ui/components/textarea";
import { Section } from "../section";
import type { Props } from "./schema";

export function Block({ id, props }: BlockProps<Props>) {
  // `setAnswer` is apart from the rest: the compiler takes whatever holds a `ref` for a ref.
  const { setAnswer, ...form } = useForm({ id, formId: props.formId, fields: props.fields });
  const { phase, errors, notice, preview } = form;

  return (
    <Section id={id} heading={props.heading}>
      {props.fields.length === 0 ? null : phase === "sent" ? (
        <p
          ref={setAnswer}
          role="status"
          tabIndex={-1}
          className="mt-8 max-w-xl rounded-md border bg-muted p-4 outline-none"
        >
          {props.successMessage}
        </p>
      ) : (
        <form
          noValidate
          onSubmit={form.onSubmit}
          aria-labelledby={props.heading ? `${id}-heading` : undefined}
          aria-label={props.heading ? undefined : "Contact form"}
          className="relative mt-8 grid max-w-xl gap-5"
        >
          {props.fields.map((field) => {
            const error = errors[field.name];
            const Control = field.type === "textarea" ? Textarea : Input;
            return (
              <div key={field.name} className="grid gap-2">
                <Label htmlFor={form.inputId(field.name)}>
                  {field.label}
                  {field.required ? (
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  ) : (
                    <span className="font-normal text-muted-foreground">(optional)</span>
                  )}
                </Label>
                <Control
                  id={form.inputId(field.name)}
                  name={field.name}
                  type={field.type === "textarea" ? undefined : field.type}
                  autoComplete={field.type === "email" ? "email" : undefined}
                  required={field.required}
                  maxLength={maxLengthOf(field)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${form.inputId(field.name)}-error` : undefined}
                  value={form.value(field.name)}
                  onChange={(event) => form.setValue(field.name, event.target.value)}
                />
                {error && (
                  <p id={`${form.inputId(field.name)}-error`} className="text-sm text-destructive">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
          {/* The honeypot: out of sight and of the tab order, and hidden from screen readers. */}
          <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
            <label>
              Leave this empty
              <input {...form.honeypot} />
            </label>
          </div>
          {notice && (
            <p role="alert" className="text-sm text-destructive">
              {notice}
            </p>
          )}
          {preview && (
            <p role="status" className="text-sm text-muted-foreground">
              Preview only: the answers are checked, but nothing is sent.
            </p>
          )}
          <div>
            <Button type="submit" size="lg" disabled={phase === "sending"}>
              {phase === "sending" ? "Sending…" : props.submitLabel}
            </Button>
          </div>
        </form>
      )}
    </Section>
  );
}

import { HONEYPOT_FIELD } from "@site-builder/contract";
import { useSubmitForm, type FormData, type SubmitResult } from "@site-builder/renderer";
import type { BlockProps } from "@site-builder/renderer";
import { Button } from "@site-builder/ui/components/button";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { Textarea } from "@site-builder/ui/components/textarea";
import { useRef, useState, type FormEvent } from "react";
import { Section } from "../section";
import type { Props } from "./schema";

type Field = Props["fields"][number];
type Phase = "editing" | "sending" | "sent";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** The contract caps a value at 5000 characters; a short field gets less. */
const maxLength = (field: Field) => (field.type === "textarea" ? 5000 : 200);

/** Field name to message, for the fields that fail. Empty when the answers are fine. */
function check(fields: Field[], values: Record<string, string>) {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = (values[field.name] ?? "").trim();
    if (field.required && value === "") errors[field.name] = `${field.label} is required`;
    else if (field.type === "email" && value !== "" && !EMAIL.test(value)) {
      errors[field.name] = "Enter an email address such as name@example.com";
    }
  }
  return errors;
}

function describe(result: Exclude<SubmitResult, { status: "sent" }>, fields: Field[]) {
  const errors: Record<string, string> = {};
  let notice = "";
  if (result.status === "invalid") {
    for (const { pointer, detail } of result.errors) {
      const name = pointer.slice(1);
      if (fields.some((field) => field.name === name)) errors[name] = detail;
      else notice = detail || "Check your answers and try again.";
    }
    notice ||= Object.keys(errors).length > 0 ? "" : "Check your answers and try again.";
  } else if (result.status === "rate-limited") {
    notice = result.retryAfter
      ? `Too many messages. Try again in ${result.retryAfter} seconds.`
      : "Too many messages. Try again in a minute.";
  } else {
    notice = "Your message could not be sent. Try again later.";
  }
  return { errors, notice };
}

export function Block({ id, props }: BlockProps<Props>) {
  const submit = useSubmitForm();
  const [values, setValues] = useState<Record<string, string>>({});
  const [trap, setTrap] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState(false);
  const [phase, setPhase] = useState<Phase>("editing");
  const status = useRef<HTMLParagraphElement>(null);
  const inputId = (name: string) => `${id}-${name}`;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (phase === "sending") return;
    const found = check(props.fields, values);
    setErrors(found);
    setNotice("");
    setPreview(false);
    const first = props.fields.find((field) => found[field.name]);
    if (first) {
      document.getElementById(inputId(first.name))?.focus();
      return;
    }
    if (!submit) {
      setPreview(true);
      return;
    }
    const data: FormData = {};
    for (const field of props.fields) {
      const value = (values[field.name] ?? "").trim();
      if (value !== "") data[field.name] = value;
    }
    // A person leaves the trap empty. A bot that fills it still sees success; the backend drops it.
    if (trap !== "") data[HONEYPOT_FIELD] = trap;
    setPhase("sending");
    const result = await submit(props.formId, data).catch((): SubmitResult => ({
      status: "failed",
    }));
    if (result.status === "sent") {
      setPhase("sent");
      setValues({});
      setTrap("");
      // The form is gone: keep the keyboard and screen reader where the answer appears.
      queueMicrotask(() => status.current?.focus());
      return;
    }
    const failure = describe(result, props.fields);
    setErrors(failure.errors);
    setNotice(failure.notice);
    setPhase("editing");
    const bad = props.fields.find((field) => failure.errors[field.name]);
    if (bad) document.getElementById(inputId(bad.name))?.focus();
  }

  return (
    <Section id={id} heading={props.heading}>
      {props.fields.length === 0 ? null : phase === "sent" ? (
        <p
          ref={status}
          role="status"
          tabIndex={-1}
          className="mt-8 max-w-xl rounded-md border bg-muted p-4 outline-none"
        >
          {props.successMessage}
        </p>
      ) : (
        <form
          noValidate
          onSubmit={(event) => void onSubmit(event)}
          aria-labelledby={props.heading ? `${id}-heading` : undefined}
          aria-label={props.heading ? undefined : "Contact form"}
          className="relative mt-8 grid max-w-xl gap-5"
        >
          {props.fields.map((field) => {
            const error = errors[field.name];
            const Control = field.type === "textarea" ? Textarea : Input;
            return (
              <div key={field.name} className="grid gap-2">
                <Label htmlFor={inputId(field.name)}>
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
                  id={inputId(field.name)}
                  name={field.name}
                  type={field.type === "textarea" ? undefined : field.type}
                  autoComplete={field.type === "email" ? "email" : undefined}
                  required={field.required}
                  maxLength={maxLength(field)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${inputId(field.name)}-error` : undefined}
                  value={values[field.name] ?? ""}
                  onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                />
                {error && (
                  <p id={`${inputId(field.name)}-error`} className="text-sm text-destructive">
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
              <input
                name={HONEYPOT_FIELD}
                tabIndex={-1}
                autoComplete="off"
                value={trap}
                onChange={(event) => setTrap(event.target.value)}
              />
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

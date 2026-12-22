import { HONEYPOT_FIELD } from "@site-builder/contract";
import { useEffect, useState, type FormEvent } from "react";
import { useSubmitForm, type FormData, type SubmitResult } from "./forms";

/** A field of a form, whatever drew it: the `form.contact` block or a canvas shape. */
export interface FormField {
  name: string;
  label: string;
  type: "text" | "email" | "textarea";
  required: boolean;
}

type Phase = "editing" | "sending" | "sent";

// A domain label holds no dot, so the match cannot backtrack over dots.
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
/** The contract caps a value at 5000 characters; a short field gets less. */
export const maxLengthOf = (field: FormField) => (field.type === "textarea" ? 5000 : 200);

/** Field name to message, for the fields that fail. Empty when the answers are fine. */
export function checkFields(fields: FormField[], values: Record<string, string>) {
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

/** What a send that did not succeed shows: a message per field, and one for the whole form. */
function describeFailure(result: Exclude<SubmitResult, { status: "sent" }>, fields: FormField[]) {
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

/**
 * The behaviour of a form, for whatever draws it: the answers, the checks before sending, the
 * honeypot, how a failure reads (a message under the field, "too many messages", "could not be
 * sent"), the "Preview only" note when this page cannot send, and the sent state. `id` makes the
 * ids of the inputs; `formId` is the form the submission belongs to.
 */
export function useForm({
  id,
  formId,
  fields,
}: {
  id: string;
  formId: string;
  fields: FormField[];
}) {
  const submit = useSubmitForm();
  const [values, setValues] = useState<Record<string, string>>({});
  const [trap, setTrap] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState(false);
  const [phase, setPhase] = useState<Phase>("editing");
  /** Where the answer to a send is read out: it takes focus once the form is gone. */
  const [status, setStatus] = useState<HTMLParagraphElement | null>(null);
  const inputId = (name: string) => `${id}-${name}`;

  // The form is gone: keep the keyboard and screen reader where the answer appears. An effect, so
  // the answer is on the page when it runs.
  useEffect(() => {
    if (phase === "sent") status?.focus();
  }, [phase, status]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (phase === "sending") return;
    const found = checkFields(fields, values);
    setErrors(found);
    setNotice("");
    setPreview(false);
    const first = fields.find((field) => found[field.name]);
    if (first) {
      document.getElementById(inputId(first.name))?.focus();
      return;
    }
    if (!submit) {
      setPreview(true);
      return;
    }
    const data: FormData = {};
    for (const field of fields) {
      const value = (values[field.name] ?? "").trim();
      if (value !== "") data[field.name] = value;
    }
    // A person leaves the trap empty. A bot that fills it still sees success; the backend drops it.
    if (trap !== "") data[HONEYPOT_FIELD] = trap;
    setPhase("sending");
    const result = await submit(formId, data).catch((): SubmitResult => ({
      status: "failed",
    }));
    if (result.status === "sent") {
      setPhase("sent");
      setValues({});
      setTrap("");
      return;
    }
    const failure = describeFailure(result, fields);
    setErrors(failure.errors);
    setNotice(failure.notice);
    setPhase("editing");
    const bad = fields.find((field) => failure.errors[field.name]);
    if (bad) document.getElementById(inputId(bad.name))?.focus();
  }

  return {
    phase,
    errors,
    notice,
    preview,
    /** Pass to the `ref` of the element that reads the answer out. */
    setAnswer: setStatus,
    inputId,
    onSubmit: (event: FormEvent) => void onSubmit(event),
    value: (name: string) => values[name] ?? "",
    setValue: (name: string, value: string) =>
      setValues((before) => ({ ...before, [name]: value })),
    /** The props of the honeypot's `<input>`: out of sight and of the tab order, which the drawing must keep. */
    honeypot: {
      name: HONEYPOT_FIELD,
      tabIndex: -1,
      autoComplete: "off",
      value: trap,
      onChange: (event: { target: { value: string } }) => setTrap(event.target.value),
    },
  };
}

import { createContext, useContext, type ReactNode } from "react";

/** What a form block hands over: flat fields, as the contract's `FormSubmission`. */
export type FormData = Record<string, string | number | boolean>;

/** How a send ended. The app that owns the data turns its errors into one of these, so blocks know no SDK. */
export type SubmitResult =
  | { status: "sent" }
  /** 422: `pointer` is `/<field name>` for a field, anything else belongs to the whole form. */
  | { status: "invalid"; errors: { pointer: string; detail: string }[] }
  /** 429: `retryAfter` in seconds, when the backend said. */
  | { status: "rate-limited"; retryAfter: number | null }
  | { status: "failed" };

export type SubmitForm = (formId: string, data: FormData) => Promise<SubmitResult>;

const FormContext = createContext<SubmitForm | null>(null);

/** Gives form blocks the way to send. Without one (the studio preview) a form is shown but not sent. */
export function FormProvider({
  submit,
  children,
}: {
  submit: SubmitForm | null;
  children: ReactNode;
}) {
  return <FormContext value={submit}>{children}</FormContext>;
}

/** The way to send a form, or null when forms are not sent here (the studio preview, static renders). */
export function useSubmitForm(): SubmitForm | null {
  return useContext(FormContext);
}

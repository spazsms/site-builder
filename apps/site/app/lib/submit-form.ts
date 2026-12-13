import type { SubmitForm, SubmitResult } from "@site-builder/renderer";

const env = import.meta.env as Record<string, string | undefined>;

/**
 * How the public site sends a form, from build-time env: `VITE_FORM_ADAPTER` is `rest` or
 * `supabase`, `VITE_FORM_URL` the backend's url (the REST base url, or the Supabase project url) and
 * `VITE_FORM_KEY` the Supabase anon key (public by design). `npm run export` sets them for the
 * backend it exported from. The SDK loads on the first submit, so it is not in the initial JS.
 */
export function createSubmitForm(siteId: string): SubmitForm {
  return async (formId, data): Promise<SubmitResult> => {
    try {
      const { sendForm } = await import("./send-form");
      return await sendForm(
        { adapter: env.VITE_FORM_ADAPTER, url: env.VITE_FORM_URL, key: env.VITE_FORM_KEY },
        siteId,
        formId,
        data,
      );
    } catch {
      return { status: "failed" };
    }
  };
}

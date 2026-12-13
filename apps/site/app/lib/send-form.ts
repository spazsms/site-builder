import type { FormData, SubmitResult } from "@site-builder/renderer";
import { createRestProvider, RateLimitError, ValidationError } from "@site-builder/sdk";
import type { SiteDataProvider } from "@site-builder/sdk";

export interface FormBackend {
  adapter?: string;
  url?: string;
  key?: string;
}

async function connect({ adapter, url, key }: FormBackend): Promise<SiteDataProvider> {
  if (adapter === "supabase" && url && key) {
    // Its own chunk: a site on a REST backend never loads supabase-js.
    const { connectSupabase } = await import("@site-builder/sdk/supabase");
    return connectSupabase(url, key).provider;
  }
  if (adapter === "rest" && url) return createRestProvider({ baseUrl: url });
  throw new Error("This site was built without a form backend (VITE_FORM_ADAPTER).");
}

/** Sends one submission and turns the SDK's errors into the result a form block shows. */
export async function sendForm(
  backend: FormBackend,
  siteId: string,
  formId: string,
  data: FormData,
): Promise<SubmitResult> {
  const provider = await connect(backend);
  try {
    await provider.submitForm(siteId, formId, data);
    return { status: "sent" };
  } catch (error) {
    if (error instanceof ValidationError) return { status: "invalid", errors: error.errors };
    if (error instanceof RateLimitError) {
      return { status: "rate-limited", retryAfter: error.retryAfter };
    }
    return { status: "failed" };
  }
}

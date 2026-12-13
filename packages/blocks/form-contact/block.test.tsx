// @vitest-environment jsdom
import { FormProvider, type SubmitForm } from "@site-builder/renderer";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderDemo } from "../render-demo";
import { Block } from "./Block";
import { schema } from "./schema";

afterEach(cleanup);

describe("form.contact", () => {
  it("renders the demo section", () => {
    const html = renderDemo("form.contact");
    expect(html).toContain('aria-labelledby="contact-form-heading"');
    expect(html).toContain('<h2 id="contact-form-heading"');
    expect(html).toContain('for="contact-form-email"');
    expect(html).toContain('type="email"');
    expect(html).toContain("<textarea");
    expect(html).not.toContain("data-unknown-block");
  });

  it("parses empty props, and draws no form until it has a field", () => {
    const props = schema.parse({});
    expect(props).toMatchObject({ formId: "contact", fields: [], submitLabel: "Send" });
    render(<Block id="empty" props={props} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("refuses the honeypot's name, a repeated name and a name the contract would refuse", () => {
    const field = { name: "x", label: "X" };
    expect(schema.safeParse({ fields: [{ ...field, name: "website" }] }).success).toBe(false);
    expect(schema.safeParse({ fields: [field, field] }).success).toBe(false);
    expect(schema.safeParse({ fields: [{ ...field, name: "a b" }] }).success).toBe(false);
    expect(schema.safeParse({ formId: "../x" }).success).toBe(false);
  });
});

const props = schema.parse({
  heading: "Write to us",
  fields: [
    { name: "email", label: "Email", type: "email", required: true },
    { name: "note", label: "Note", type: "textarea" },
  ],
  successMessage: "Got it.",
});

function setup(submit: SubmitForm | null) {
  render(
    <FormProvider submit={submit}>
      <Block id="contact" props={props} />
    </FormProvider>,
  );
  const email = screen.getByLabelText(/Email/);
  const send = () => fireEvent.click(screen.getByRole("button", { name: "Send" }));
  return { email, send };
}

describe("the contact form", () => {
  it("shows an accessible error and sends nothing while a required field is empty or wrong", async () => {
    const submit = vi.fn<SubmitForm>();
    const { email, send } = setup(submit);
    send();
    expect(await screen.findByText("Email is required")).toBeTruthy();
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(email.getAttribute("aria-describedby")).toBe("contact-email-error");
    expect(document.activeElement).toBe(email);

    fireEvent.change(email, { target: { value: "nope" } });
    send();
    expect(await screen.findByText(/Enter an email address/)).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();
  });

  it("sends the answers and shows the thank-you message", async () => {
    const submit = vi.fn<SubmitForm>().mockResolvedValue({ status: "sent" });
    const { email, send } = setup(submit);
    fireEvent.change(email, { target: { value: " a@b.co " } });
    send();
    const done = await screen.findByRole("status");
    expect(done.textContent).toBe("Got it.");
    // Trimmed; the empty optional field and the empty honeypot are left out.
    expect(submit).toHaveBeenCalledWith("contact", { email: "a@b.co" });
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
  });

  it("still sends a filled honeypot, and shows success to the bot", async () => {
    const submit = vi.fn<SubmitForm>().mockResolvedValue({ status: "sent" });
    const { email, send } = setup(submit);
    fireEvent.change(email, { target: { value: "bot@x.co" } });
    const trap = document.querySelector<HTMLInputElement>('input[name="website"]')!;
    expect(trap.closest("[aria-hidden]")).toBeTruthy();
    expect(trap.tabIndex).toBe(-1);
    fireEvent.change(trap, { target: { value: "spam.example" } });
    send();
    await screen.findByRole("status");
    expect(submit).toHaveBeenCalledWith("contact", { email: "bot@x.co", website: "spam.example" });
  });

  it("puts a 422 on its field", async () => {
    const submit = vi.fn<SubmitForm>().mockResolvedValue({
      status: "invalid",
      errors: [{ pointer: "/email", detail: "Not accepted" }],
    });
    const { email, send } = setup(submit);
    fireEvent.change(email, { target: { value: "a@b.co" } });
    send();
    expect(await screen.findByText("Not accepted")).toBeTruthy();
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("button", { name: "Send" })).toBeTruthy();
  });

  it("says when to try again after a 429, and keeps the answers", async () => {
    const submit = vi
      .fn<SubmitForm>()
      .mockResolvedValue({ status: "rate-limited", retryAfter: 30 });
    const { email, send } = setup(submit);
    fireEvent.change(email, { target: { value: "a@b.co" } });
    send();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Too many messages. Try again in 30 seconds.");
    expect((email as HTMLInputElement).value).toBe("a@b.co");
  });

  it("reports a failed send, including a send that throws", async () => {
    const submit = vi.fn<SubmitForm>().mockRejectedValue(new Error("offline"));
    const { email, send } = setup(submit);
    fireEvent.change(email, { target: { value: "a@b.co" } });
    send();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/could not be sent/));
  });

  it("checks the answers but sends nothing without a provider (the studio preview)", async () => {
    const { email, send } = setup(null);
    send();
    expect(await screen.findByText("Email is required")).toBeTruthy();
    fireEvent.change(email, { target: { value: "a@b.co" } });
    send();
    expect((await screen.findByRole("status")).textContent).toMatch(/Preview only/);
  });
});

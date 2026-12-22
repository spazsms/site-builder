// @vitest-environment jsdom
import { FormProvider, type SubmitForm, type SubmitResult } from "@site-builder/renderer";
import type { Item } from "@site-builder/schema";
import { buttonItem, canvasSite, shape } from "@site-builder/schema/testing/canvas";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FORM_SENT, FrameView } from "./FrameView";

afterEach(cleanup);

const doc = canvasSite();
const field = (more: Partial<Extract<Item, { type: "field" }>> = {}): Item => ({
  id: "email",
  x: 24,
  y: 24,
  w: 432,
  h: 72,
  type: "field",
  name: "email",
  label: "Email",
  input: "email",
  required: true,
  ...more,
});
const signup = shape("signup", [field(), buttonItem("send", { type: "form" })], { w: 480, h: 240 });
const frame = { w: 960, h: 1200, shapes: [signup] };

const show = (submit: SubmitForm | null) =>
  render(
    <FormProvider submit={submit}>
      <FrameView doc={doc} frame={frame} />
    </FormProvider>,
  );
const type = (value: string) =>
  fireEvent.change(screen.getByLabelText(/Email/), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: "Pre-order Mote" }));
const sends = (result: SubmitResult) => vi.fn<SubmitForm>(() => Promise.resolve(result));

describe("a shape with a field", () => {
  it("is one form, named for the shape, with a labelled input, a submit button and a honeypot", () => {
    const html = renderToStaticMarkup(<FrameView doc={doc} frame={frame} />);
    expect(html).toMatch(/<form[^>]*id="shape-signup"[^>]*aria-label="signup"/);
    expect(html).toContain('<label for="signup-email">Email');
    expect(html).toMatch(/<input[^>]*id="signup-email"[^>]*type="email"/);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*data-action="form"/);
    expect(html).toContain('name="website"');
    expect(html).toContain("aria-hidden");
  });

  it("is not a form when it holds no field, and its form button is then disabled", () => {
    const plain = shape("plain", [buttonItem("send", { type: "form" })]);
    const html = renderToStaticMarkup(
      <FrameView doc={doc} frame={{ w: 960, h: 1200, shapes: [plain] }} />,
    );
    expect(html).not.toContain("<form");
    expect(html).toMatch(/<button[^>]*disabled/);
  });
});

describe("sending it", () => {
  it("checks the answers first: a missing required field and a bad address stay on the page", () => {
    const submit = sends({ status: "sent" });
    show(submit);
    send();
    expect(screen.getByText("Email is required")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/Email/));
    type("not-an-address");
    send();
    expect(screen.getByText("Enter an email address such as name@example.com")).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();
  });

  it("sends the answers as the shape's form, then says it was sent in place of the fields", async () => {
    const submit = sends({ status: "sent" });
    show(submit);
    type("  mote@example.com ");
    send();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(FORM_SENT));
    expect(submit).toHaveBeenCalledWith("signup", { email: "mote@example.com" });
    expect(document.getElementById("shape-signup")!.hasAttribute("data-sent")).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("status"));
  });

  it("sends what a bot put in the trap, so the backend can drop it", async () => {
    const submit = sends({ status: "sent" });
    const { container } = show(submit);
    type("mote@example.com");
    fireEvent.change(container.querySelector('input[name="website"]')!, {
      target: { value: "spam" },
    });
    send();
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit).toHaveBeenCalledWith("signup", { email: "mote@example.com", website: "spam" });
  });

  it("says when there were too many, with the wait", async () => {
    show(sends({ status: "rate-limited", retryAfter: 30 }));
    type("mote@example.com");
    send();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Too many messages. Try again in 30 seconds.",
    );
    // The form stays, with what was typed, to try again.
    expect(screen.getByLabelText<HTMLInputElement>(/Email/).value).toBe("mote@example.com");
  });

  it("says when it could not be sent, and shows the backend's words under the field it names", async () => {
    show(sends({ status: "failed" }));
    type("mote@example.com");
    send();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Your message could not be sent. Try again later.",
    );
    cleanup();
    show(sends({ status: "invalid", errors: [{ pointer: "/email", detail: "Not accepted" }] }));
    type("mote@example.com");
    send();
    expect(await screen.findByText("Not accepted")).toBeTruthy();
    expect(screen.getByLabelText(/Email/).getAttribute("aria-invalid")).toBe("true");
  });

  it("is Preview only where nothing can be sent", () => {
    show(null);
    type("mote@example.com");
    send();
    expect(
      screen.getByText("Preview only: the answers are checked, but nothing is sent."),
    ).toBeTruthy();
  });
});

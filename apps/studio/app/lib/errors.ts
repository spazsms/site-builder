import { ApiError, ValidationError } from "@site-builder/sdk";

/** A server refusal in words for the user: field details for a 422, else the error's title. */
export function describeError(error: unknown) {
  if (error instanceof ValidationError && error.errors.length > 0) {
    return error.errors.map((e) => e.detail).join(" ");
  }
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Try again.";
}

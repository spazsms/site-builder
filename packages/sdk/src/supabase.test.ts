import { describe, expect, it } from "vitest";
import { ApiError, ConflictError, UnauthorizedError, ValidationError } from "./errors";
import { errorFromPostgrest } from "./supabase";

describe("errorFromPostgrest", () => {
  it("maps a PT status code and its Problem Details fields", () => {
    const error = errorFromPostgrest(
      {
        code: "PT422",
        message: "Invalid request",
        details: '{"errors":[{"pointer":"/name","detail":"Too long"}]}',
      },
      422,
    );
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).errors).toEqual([{ pointer: "/name", detail: "Too long" }]);
    expect(
      errorFromPostgrest({ code: "PT412", message: "Draft changed", details: "" }, 412),
    ).toBeInstanceOf(ConflictError);
  });

  it("keeps the HTTP status of any other error", () => {
    const expired = errorFromPostgrest({ code: "PGRST301", message: "JWT expired" }, 401);
    expect(expired).toBeInstanceOf(UnauthorizedError);
    const other = errorFromPostgrest({ code: "22P02", message: "bad input", details: null }, 400);
    expect(other).toBeInstanceOf(ApiError);
    expect(other.status).toBe(400);
  });
});

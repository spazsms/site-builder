// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { NoWebglContext, useDeviceTier } from "./deviceTier";

function Tier() {
  return <p>{useDeviceTier("scene")}</p>;
}

describe("NoWebglContext", () => {
  afterEach(cleanup);

  it("makes the device tier static, whatever the browser can do", () => {
    render(
      <NoWebglContext value>
        <Tier />
      </NoWebglContext>,
    );
    expect(screen.getByText("static")).toBeTruthy();
  });
});

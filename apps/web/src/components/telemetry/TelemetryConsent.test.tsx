import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import "@/i18n";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { configureTelemetry, getConsent, setConsent } from "@/lib/telemetry";
import * as telemetry from "@/lib/telemetry";
import { TelemetryConsentPrompt, TelemetrySettingRow } from "./TelemetryConsent";

const show = () =>
  render(
    <MemoryRouter>
      <TelemetryConsentPrompt />
      <TelemetrySettingRow />
    </MemoryRouter>
  );

/** By position, not label: another test file mocks react-i18next for the whole run. */
const promptButtons = () => screen.queryAllByRole("button");
const [DECLINE, ACCEPT] = [0, 1];

beforeEach(() => {
  setConsent("unset");
  configureTelemetry({ events: true });
});
afterEach(() => {
  cleanup();
  configureTelemetry({});
  setConsent("unset");
});

describe("telemetry consent", () => {
  test("shows nothing when this build cannot send", () => {
    configureTelemetry({});
    show();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  test("the switch starts off, and agreeing in the prompt turns it on and closes the prompt", () => {
    show();
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
    fireEvent.click(promptButtons()[ACCEPT]!);
    expect(getConsent()).toBe("granted");
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
    expect(promptButtons()).toHaveLength(0);
  });

  test("declining closes the prompt and the switch can change it later", () => {
    show();
    fireEvent.click(promptButtons()[DECLINE]!);
    expect(getConsent()).toBe("denied");
    expect(promptButtons()).toHaveLength(0);
    fireEvent.click(screen.getByRole("switch"));
    expect(getConsent()).toBe("granted");
  });
});

test("ErrorBoundary reports the crash it catches", () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const report = spyOn(telemetry, "reportError").mockImplementation(() => {});
  const crash = new RangeError("broken");
  const Broken = (): never => {
    throw crash;
  };
  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>
  );
  expect(report.mock.calls.map(([error]) => error)).toEqual([crash]);
  report.mockRestore();
  quiet.mockRestore();
});

import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { accountDeletionApi } from "@/lib/account-deletion-api";
import { ApiError } from "@/lib/api-client";
import { SUPPORTED_LANGUAGE_CODES } from "@/i18n/supported-languages";
import { DEVELOPER_NAME, PRIVACY_EMAIL } from "@/lib/legal";
import { DeleteAccountPage } from "./DeleteAccountPage";
import { PrivacyPolicyPage } from "./PrivacyPolicyPage";
import { TermsOfServicePage } from "./TermsOfServicePage";

let loggedOut = 0;
const auth = { user: null, logout: async () => void loggedOut++ } as unknown as AuthContextValue;

function open(path: string) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
          <Route path="/" element={<p>first page</p>} />
          <Route path="/register" element={<Link to="/terms">to the terms</Link>} />
          <Route path="/delete-account" element={<DeleteAccountPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

beforeEach(async () => {
  loggedOut = 0;
  await i18n.changeLanguage("en");
});
afterEach(cleanup);

describe("PrivacyPolicyPage", () => {
  test.each(SUPPORTED_LANGUAGE_CODES)("is complete in %s", async (language) => {
    await i18n.changeLanguage(language);
    const { container } = open("/privacy");
    const text = container.textContent!;
    for (const name of ["Versado", DEVELOPER_NAME, PRIVACY_EMAIL]) expect(text).toContain(name);
    for (const name of ["Google", "Stripe", "Resend", "Render", "Neon", "Vercel", "Sentry"]) expect(text).toContain(name);
    expect(text).not.toContain("{{");
    expect(text).not.toMatch(/\[[^\]]+\]/); // A placeholder someone still has to fill in.
    expect(text).not.toContain("privacy.");
    expect(container.querySelector("#retention")).toBeTruthy();
    expect(container.querySelector("#deletion a[href='/delete-account']")).toBeTruthy();
  });
});

describe("Back on a legal page", () => {
  test.each(["/privacy", "/terms"])("%s opened from a shared link leads into Versado", (path) => {
    open(path);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("first page")).toBeTruthy();
  });

  test("the terms lead back to the form they were opened from", () => {
    open("/register");
    fireEvent.click(screen.getByRole("link", { name: "to the terms" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("link", { name: "to the terms" })).toBeTruthy();
  });
});

describe("DeleteAccountPage", () => {
  test("sends a link and never says whether the account exists", async () => {
    const request = spyOn(accountDeletionApi, "request").mockResolvedValue({ success: true });
    open("/delete-account");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Versado");

    fireEvent.change(screen.getByLabelText("Account email"), { target: { value: "Ana@Example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send deletion link" }));

    expect((await screen.findByRole("status")).textContent).toContain("If ana@example.com has a Versado account");
    expect(request).toHaveBeenCalledWith("ana@example.com");
    request.mockRestore();
  });

  test("explains a bad address without calling the API", () => {
    const request = spyOn(accountDeletionApi, "request");
    open("/delete-account");
    fireEvent.click(screen.getByRole("button", { name: "Send deletion link" }));
    expect(screen.getByRole("alert").textContent).toContain("valid email");
    expect(request).not.toHaveBeenCalled();
    request.mockRestore();
  });

  test("opening the emailed link deletes nothing until the button is pressed", async () => {
    const confirm = spyOn(accountDeletionApi, "confirm").mockResolvedValue({ success: true });
    open("/delete-account#token=abc.def");
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    await screen.findByRole("heading", { name: "Your account is deleted" });
    expect(confirm).toHaveBeenCalledWith("abc.def");
    expect(loggedOut).toBe(1);
    confirm.mockRestore();
  });

  test("an expired link offers a new one", async () => {
    const confirm = spyOn(accountDeletionApi, "confirm").mockRejectedValue(
      new ApiError(400, "Request failed", "INVALID_DELETION_TOKEN")
    );
    open("/delete-account#token=old");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect((await screen.findByRole("alert")).textContent).toContain("has not been deleted");

    fireEvent.click(screen.getByRole("button", { name: "Ask for a new link" }));
    expect(screen.getByLabelText("Account email")).toBeTruthy();
    confirm.mockRestore();
  });

  test("says the account is still there when billing could not be cancelled", async () => {
    const confirm = spyOn(accountDeletionApi, "confirm").mockRejectedValue(
      new ApiError(502, "Request failed", "BILLING_CANCEL_FAILED")
    );
    open("/delete-account#token=abc");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect((await screen.findByRole("alert")).textContent).toContain("subscription");
    expect(loggedOut).toBe(0);
    confirm.mockRestore();
  });
});

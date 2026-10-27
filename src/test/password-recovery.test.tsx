import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ForgotPasswordPage } from "@/components/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "@/components/auth/ResetPasswordPage";
import { supabase } from "@/lib/supabase";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      resetPasswordForEmail: vi.fn(),
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      updateUser: vi.fn(),
    },
  },
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

const auth = supabase.auth;

describe("password recovery pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    sessionStorage.removeItem("creatorbid.password-recovery-at");
  });

  it("requests a recovery email with the current origin and generic confirmation", async () => {
    vi.mocked(auth.resetPasswordForEmail).mockResolvedValueOnce({ data: {}, error: null } as never);
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "creator@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    await waitFor(() => expect(auth.resetPasswordForEmail).toHaveBeenCalledOnce());
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("creator@example.com", {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "If an account exists for that email, a password reset link is on its way.",
    );
  });

  it("does not offer password changes when the recovery session is missing", async () => {
    vi.mocked(auth.getSession).mockResolvedValueOnce({
      data: { session: null },
      error: null,
    } as never);
    render(<ResetPasswordPage />);

    expect(await screen.findByText(/invalid, expired, or already used/)).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("does not accept an unrelated existing session as a recovery link", async () => {
    vi.mocked(auth.getSession).mockResolvedValueOnce({
      data: { session: { access_token: "ordinary-session" } },
      error: null,
    } as never);
    render(<ResetPasswordPage />);

    expect(await screen.findByText(/invalid, expired, or already used/)).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("updates the password without sending the confirmation value", async () => {
    vi.mocked(auth.getSession).mockResolvedValueOnce({
      data: { session: { access_token: "test-session" } },
      error: null,
    } as never);
    vi.mocked(auth.updateUser).mockResolvedValueOnce({ data: { user: {} }, error: null } as never);
    sessionStorage.setItem("creatorbid.password-recovery-at", String(Date.now()));
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("New password"), {
      target: { value: "a-secure-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "a-secure-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));

    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledOnce());
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "a-secure-password" });
    expect(await screen.findByText("Your password has been updated.")).toBeInTheDocument();
  });
});

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignupForm } from "./SignupForm";
import { supabase } from "@/lib/supabase";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { signUp: vi.fn() } },
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

const signUp = vi.mocked(supabase.auth.signUp);

function fillSignupForm(role: "brand" | "creator", confirmPassword: string) {
  const nameLabel = role === "brand" ? "Company name" : "Your name";
  fireEvent.change(screen.getByLabelText(nameLabel), { target: { value: "Sample Account" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sample@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "matching-password" } });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: confirmPassword },
  });
}

describe("SignupForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(["brand", "creator"] as const)(
    "requires matching passwords for %s signup",
    async (role) => {
      render(<SignupForm role={role} />);
      fillSignupForm(role, "different-password");
      fireEvent.click(screen.getByRole("button", { name: "Create account" }));

      expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
      expect(signUp).not.toHaveBeenCalled();
    },
  );

  it.each(["brand", "creator"] as const)(
    "does not send confirmation as account metadata for %s signup",
    async (role) => {
      signUp.mockResolvedValueOnce({ data: { user: null, session: null }, error: null } as never);
      render(<SignupForm role={role} />);
      fillSignupForm(role, "matching-password");
      fireEvent.click(screen.getByRole("button", { name: "Create account" }));

      await waitFor(() => expect(signUp).toHaveBeenCalledOnce());
      expect(signUp).toHaveBeenCalledWith({
        email: "sample@example.com",
        password: "matching-password",
        options: { data: { full_name: "Sample Account", role } },
      });
    },
  );
});

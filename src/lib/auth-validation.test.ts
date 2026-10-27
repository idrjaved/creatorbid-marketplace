import { describe, expect, it } from "vitest";
import { forgotPasswordSchema, resetPasswordSchema, signupSchema } from "./schemas";

describe("authentication validation", () => {
  const signupValues = {
    name: "Creator",
    email: "creator@example.com",
    password: "secure-password",
    confirmPassword: "secure-password",
  };

  it("requires matching signup passwords without relaxing the minimum length", () => {
    expect(signupSchema.safeParse(signupValues).success).toBe(true);
    expect(signupSchema.safeParse({ ...signupValues, confirmPassword: "different" }).success).toBe(
      false,
    );
    expect(
      signupSchema.safeParse({ ...signupValues, password: "short", confirmPassword: "short" })
        .success,
    ).toBe(false);
  });

  it("validates recovery email and matching reset passwords", () => {
    expect(forgotPasswordSchema.safeParse({ email: "creator@example.com" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        password: "new-password",
        confirmPassword: "new-password",
      }).success,
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        password: "new-password",
        confirmPassword: "wrong-password",
      }).success,
    ).toBe(false);
  });
});

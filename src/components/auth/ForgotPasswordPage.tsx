import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Field } from "@/components/forms/Field";
import { supabase } from "@/lib/supabase";
import { forgotPasswordSchema } from "@/lib/schemas";

export function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onTouched",
  });

  const onSubmit = async ({ email }: z.infer<typeof forgotPasswordSchema>) => {
    setMessage("");
    try {
      const redirectTo = new URL("/reset-password", window.location.origin).toString();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) throw error;
    } catch {
      setMessage("We couldn’t send a reset email right now. Please try again.");
      return;
    }

    setSent(true);
    setMessage("If an account exists for that email, a password reset link is on its way.");
  };

  return (
    <div className="mx-auto max-w-lg px-5 py-12 sm:py-16">
      <div className="mb-7 text-center">
        <p className="mb-3 text-sm font-semibold text-primary">Account recovery</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Forgot your password?</h1>
        <p className="mt-3 text-muted-foreground">
          Enter your email and we’ll send a link to reset your password.
        </p>
      </div>

      <form
        className="space-y-5 rounded-2xl border bg-card p-6 shadow-card sm:p-8"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className="field-input"
            disabled={sent}
            {...register("email")}
          />
        </Field>
        {message && (
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
            {message}
          </p>
        )}
        {!sent && (
          <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
            {isSubmitting ? "Sending link..." : "Send reset link"}
          </button>
        )}
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Remembered your password?{" "}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Back to log in
        </Link>
      </p>
    </div>
  );
}

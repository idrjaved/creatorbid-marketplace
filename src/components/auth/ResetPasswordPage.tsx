import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Field } from "@/components/forms/Field";
import { supabase } from "@/lib/supabase";
import { resetPasswordSchema } from "@/lib/schemas";

const recoverySessionKey = "creatorbid.password-recovery-at";

export function ResetPasswordPage() {
  const [checkingLink, setCheckingLink] = useState(true);
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  const [message, setMessage] = useState("");
  const [updated, setUpdated] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
    mode: "onTouched",
  });

  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") {
        if (session) sessionStorage.setItem(recoverySessionKey, String(Date.now()));
        setRecoveryAvailable(Boolean(session));
        setCheckingLink(false);
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      const recoveryAt = Number(sessionStorage.getItem(recoverySessionKey));
      const recentRecovery = recoveryAt > 0 && Date.now() - recoveryAt < 60 * 60 * 1000;
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const recoveryInUrl =
        fragment.get("type") === "recovery" &&
        fragment.get("access_token") === data.session?.access_token;
      setRecoveryAvailable(Boolean(data.session) && !error && (recentRecovery || recoveryInUrl));
      setCheckingLink(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const onSubmit = async (values: z.infer<typeof resetPasswordSchema>) => {
    setMessage("");
    try {
      const { error } = await supabase.auth.updateUser({ password: values.password });
      if (error) throw error;
    } catch {
      setMessage(
        "We couldn’t update your password. The reset link may have expired; request a new one and try again.",
      );
      return;
    }
    sessionStorage.removeItem(recoverySessionKey);
    setUpdated(true);
    setMessage("Your password has been updated.");
  };

  return (
    <div className="mx-auto max-w-lg px-5 py-12 sm:py-16">
      <div className="mb-7 text-center">
        <p className="mb-3 text-sm font-semibold text-primary">Account recovery</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Reset your password</h1>
        <p className="mt-3 text-muted-foreground">Choose a new password for your account.</p>
      </div>

      {checkingLink ? (
        <p
          role="status"
          className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground shadow-card"
        >
          Verifying your reset link...
        </p>
      ) : !recoveryAvailable ? (
        <div className="space-y-4 rounded-2xl border bg-card p-6 text-center shadow-card sm:p-8">
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
            This reset link is invalid, expired, or already used. Request a new link to continue.
          </p>
          <Link to="/forgot-password" className="btn btn-primary">
            Request a new reset link
          </Link>
        </div>
      ) : (
        <form
          className="space-y-5 rounded-2xl border bg-card p-6 shadow-card sm:p-8"
          onSubmit={handleSubmit(onSubmit)}
          noValidate
        >
          {!updated && (
            <>
              <Field
                label="New password"
                htmlFor="password"
                error={errors.password?.message}
                help="At least 8 characters"
              >
                <PasswordInput
                  id="password"
                  autoComplete="new-password"
                  {...register("password")}
                />
              </Field>
              <Field
                label="Confirm new password"
                htmlFor="confirmPassword"
                error={errors.confirmPassword?.message}
              >
                <PasswordInput
                  id="confirmPassword"
                  autoComplete="new-password"
                  {...register("confirmPassword")}
                />
              </Field>
            </>
          )}
          {message && (
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              {message}
            </p>
          )}
          {!updated && (
            <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
              {isSubmitting ? "Updating password..." : "Update password"}
            </button>
          )}
          {updated && (
            <Link to="/login" className="btn btn-primary w-full">
              Continue to log in
            </Link>
          )}
        </form>
      )}
    </div>
  );
}


import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Field } from "@/components/forms/Field";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { signupSchema } from "@/lib/schemas";
import type { UserRole } from "@/lib/types";
import { supabase } from "@/lib/supabase";

const copy: Record<
  UserRole,
  {
    title: string;
    sub: string;
    name: string;
    other: "/signup/brand" | "/signup/creator";
    otherLabel: string;
  }
> = {
  brand: {
    title: "Create a brand account",
    sub: "Publish campaigns and compare creator bids.",
    name: "Company name",
    other: "/signup/creator",
    otherLabel: "I'm a creator instead",
  },
  creator: {
    title: "Create a creator account",
    sub: "Build your profile and bid on campaigns.",
    name: "Your name",
    other: "/signup/brand",
    otherLabel: "I'm a brand instead",
  },
};

export function SignupForm({ role }: { role: UserRole }) {
  const c = copy[role];
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof signupSchema>>({
    resolver: zodResolver(signupSchema),
    mode: "onTouched",
  });

  const onSubmit = async (values: z.infer<typeof signupSchema>) => {
    setMessage("");
    setSubmitting(true);

    try {
      const { name, email, password } = values;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: name.trim(),
            role,
          },
        },
      });

      if (error) throw error;

      if (data.user && !data.session) {
        setMessage(
          "Account created. Please check your email for a confirmation link."
        );
      } else {
        setMessage("Account created successfully. You can now log in.");
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to create your account. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-5 py-12 sm:py-16">
      <div className="mb-7 text-center">
      <p className="mb-3 text-sm font-semibold text-primary">
        {role === "brand" ? "For brands" : "For creators"}
      </p>

      <h1 className="text-3xl font-semibold sm:text-4xl">{c.title}</h1>
      <p className="mt-3 text-muted-foreground">{c.sub}</p>
      </div>

      <form
        className="space-y-5 rounded-2xl border bg-card p-6 shadow-card sm:p-8"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <Field label={c.name} htmlFor="name" error={errors.name?.message}>
          <input
            id="name"
            autoComplete="name"
            className="field-input"
            {...register("name")}
          />
        </Field>

        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className="field-input"
            {...register("email")}
          />
        </Field>

        <Field
          label="Password"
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
          label="Confirm password"
          htmlFor="confirmPassword"
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            {...register("confirmPassword")}
          />
        </Field>

        {message && (
          <p role="status" aria-live="polite" className="text-sm break-words">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="btn btn-primary w-full"
        >
          {submitting ? "Creating account..." : "Create account"}
        </button>
      </form>

      <div className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
        <Link to={c.other} className="text-primary hover:underline">
          {c.otherLabel}
        </Link>
        <Link
          to="/login"
          className="text-muted-foreground hover:text-foreground"
        >
          Already have an account?
        </Link>
      </div>
    </div>
  );
}

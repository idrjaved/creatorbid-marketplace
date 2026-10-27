
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Field } from "@/components/forms/Field";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { loginSchema } from "@/lib/schemas";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Log in — CreatorBid" },
      {
        name: "description",
        content: "Log in to your CreatorBid brand or creator account.",
      },
      { property: "og:title", content: "Log in — CreatorBid" },
      { property: "og:description", content: "Access your CreatorBid account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    mode: "onTouched",
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setMessage("");
    setSubmitting(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      });

      if (error) throw error;
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError) {
        setMessage("You are logged in, but your profile could not be loaded.");
        return;
      }

      if (profile?.role === "brand") {
        await navigate({ to: "/brand" });
      } else if (profile?.role === "creator") {
        await navigate({ to: "/creator" });
      } else {
        setMessage("Login successful, but your account role could not be identified.");
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to log in. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-5 py-12 sm:py-16">
      <div className="mb-7 text-center">
      <p className="mb-3 text-sm font-semibold text-primary">CreatorBid account</p>
      <h1 className="text-3xl font-semibold sm:text-4xl">Welcome back</h1>
      <p className="mt-3 text-muted-foreground">
        One log-in for brands and creators.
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
            {...register("email")}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
        >
          <PasswordInput
            id="password"
            autoComplete="current-password"
            {...register("password")}
          />
        </Field>

        <div className="-mt-2 text-right">
          <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>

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
          {submitting ? "Logging in..." : "Log in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link to="/signup/brand" className="text-primary hover:underline">
          Join as a brand
        </Link>{" "}
        or{" "}
        <Link to="/signup/creator" className="text-primary hover:underline">
          join as a creator
        </Link>
        .
      </p>
    </div>
  );
}

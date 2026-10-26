import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { NotConnectedNotice } from "@/components/demo/Notices";
import { Field } from "@/components/forms/Field";
import { loginSchema } from "@/lib/schemas";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Log in — CreatorBid" },
      { name: "description", content: "Log in to your CreatorBid brand or creator account." },
      { property: "og:title", content: "Log in — CreatorBid" },
      { property: "og:description", content: "Access your CreatorBid account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { register, formState: { errors } } = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), mode: "onTouched" });
  return (
    <div className="mx-auto max-w-md px-5 py-14">
      <h1 className="text-3xl font-semibold">Welcome back</h1>
      <p className="mt-2 text-muted-foreground">One log-in for brands and creators.</p>
      <form className="mt-8 space-y-4 rounded-xl border bg-card p-6 shadow-card" onSubmit={(e) => e.preventDefault()} noValidate>
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <input id="email" type="email" autoComplete="email" className="field-input" {...register("email")} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message}>
          <input id="password" type="password" autoComplete="current-password" className="field-input" {...register("password")} />
        </Field>
        <NotConnectedNotice action="Log-in" />
        <button type="submit" disabled className="btn btn-primary w-full">Log in</button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        New here? <Link to="/signup/brand" className="text-primary hover:underline">Join as a brand</Link> or{" "}
        <Link to="/signup/creator" className="text-primary hover:underline">join as a creator</Link>.
      </p>
    </div>
  );
}

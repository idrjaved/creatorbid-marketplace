import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { NotConnectedNotice } from "@/components/demo/Notices";
import { Field } from "@/components/forms/Field";
import { signupSchema } from "@/lib/schemas";
import type { UserRole } from "@/lib/types";

const copy: Record<UserRole, { title: string; sub: string; name: string; other: "/signup/brand" | "/signup/creator"; otherLabel: string }> = {
  brand: { title: "Create a brand account", sub: "Publish campaigns and compare creator bids.", name: "Company name", other: "/signup/creator", otherLabel: "I'm a creator instead" },
  creator: { title: "Create a creator account", sub: "Build your profile and bid on campaigns.", name: "Your name", other: "/signup/brand", otherLabel: "I'm a brand instead" },
};

export function SignupForm({ role }: { role: UserRole }) {
  const c = copy[role];
  const { register, formState: { errors } } = useForm<z.infer<typeof signupSchema>>({ resolver: zodResolver(signupSchema), mode: "onTouched" });
  return (
    <div className="mx-auto max-w-md px-5 py-14">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">{role === "brand" ? "For brands" : "For creators"}</p>
      <h1 className="mt-2 text-3xl font-semibold">{c.title}</h1>
      <p className="mt-2 text-muted-foreground">{c.sub}</p>
      <form className="mt-8 space-y-4 rounded-xl border bg-card p-6 shadow-card" onSubmit={(e) => e.preventDefault()} noValidate>
        <Field label={c.name} htmlFor="name" error={errors.name?.message}>
          <input id="name" className="field-input" {...register("name")} />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <input id="email" type="email" autoComplete="email" className="field-input" {...register("email")} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message} help="At least 8 characters">
          <input id="password" type="password" autoComplete="new-password" className="field-input" {...register("password")} />
        </Field>
        <NotConnectedNotice action="Sign-up" />
        <button type="submit" disabled className="btn btn-primary w-full">Create account</button>
      </form>
      <div className="mt-6 flex justify-between text-sm">
        <Link to={c.other} className="text-primary hover:underline">{c.otherLabel}</Link>
        <Link to="/login" className="text-muted-foreground hover:text-foreground">Already have an account?</Link>
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { apiClient, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const schema = z.object({
  newPassword: z.string()
    .min(12, "Use at least 12 characters.")
    .max(128, "Use at most 128 characters.")
    .regex(/[A-Z]/, "Add at least one uppercase letter.")
    .regex(/[a-z]/, "Add at least one lowercase letter.")
    .regex(/[0-9]/, "Add at least one number.")
    .regex(/[^A-Za-z0-9]/, "Add at least one special character."),
  confirmPassword: z.string().min(1, "Confirm your new password."),
}).refine((values) => values.newPassword === values.confirmPassword, {
  path: ["confirmPassword"], message: "Passwords do not match.",
});

const inputClass = "h-11 w-full rounded-xl border border-[#DCE2E9] bg-white px-3.5 pr-11 text-sm text-[#17233D] outline-none transition focus:border-[#F36F21] focus:ring-4 focus:ring-[#F36F21]/10";

function subscribeToHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
function getResetToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
}
function getNoTokenServerSnapshot() { return ""; }
function getClientHydratedSnapshot() { return true; }
function getServerHydratedSnapshot() { return false; }

export function ResetPasswordForm() {
  const token = React.useSyncExternalStore(subscribeToHash, getResetToken, getNoTokenServerSnapshot);
  const hydrated = React.useSyncExternalStore(subscribeToHash, getClientHydratedSnapshot, getServerHydratedSnapshot);
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [visible, setVisible] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [success, setSuccess] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const checks = [password.length >= 12 && password.length <= 128, /[A-Z]/.test(password), /[a-z]/.test(password), /[0-9]/.test(password), /[^A-Za-z0-9]/.test(password)];
  const requirements: [string, boolean][] = [
    ["12–128 characters", checks[0]],
    ["At least one uppercase letter", checks[1]],
    ["At least one lowercase letter", checks[2]],
    ["At least one number", checks[3]],
    ["At least one special character", checks[4]],
  ];
  const score = checks.filter(Boolean).length;
  const strength = !password || score < 3 ? "Weak" : score < 5 ? "Medium" : "Strong";

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const parsed = schema.safeParse({ newPassword: password, confirmPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your password and try again.");
      return;
    }
    if (!token) {
      setError("This password reset link is missing or invalid. Request a new link.");
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post("/auth/reset-password", { token, newPassword: password, confirmPassword });
      setSuccess(true);
      setPassword("");
      setConfirmPassword("");
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not reset your password. Request a new link and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!hydrated) return <div className="h-48 animate-pulse rounded-2xl bg-slate-100" aria-label="Loading reset form" />;

  if (success) return <div className="space-y-4 text-center">
    <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><ShieldCheck className="h-6 w-6" /></span>
    <h2 className="text-2xl font-bold text-[#17233D]">Password reset</h2>
    <p className="text-sm text-[#64748B]">Your password has been updated and existing sessions were signed out.</p>
    <Link href="/login" className="inline-flex h-10 items-center justify-center rounded-xl bg-[#F36F21] px-4 text-sm font-semibold text-white hover:bg-[#E66115]">Return to sign in</Link>
  </div>;

  if (!token) return <div className="space-y-4 text-center">
    <h2 className="text-2xl font-bold text-[#17233D]">Reset link unavailable</h2>
    <p className="text-sm text-[#64748B]">This link is missing or invalid. Request a new password reset email.</p>
    <Link href="/forgot-password" className="inline-flex h-10 items-center justify-center rounded-xl bg-[#F36F21] px-4 text-sm font-semibold text-white hover:bg-[#E66115]">Request another link</Link>
  </div>;

  return <form onSubmit={submit} noValidate className="space-y-4">
    <div><h2 className="text-2xl font-bold text-[#17233D]">Set a new password</h2><p className="mt-1 text-sm text-[#64748B]">Choose a strong password for your PlaceCampus account.</p></div>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">{error}</p>}
    {([["new-password", "New password", password, setPassword], ["confirm-password", "Confirm new password", confirmPassword, setConfirmPassword]] as const).map(([id, label, value, setter]) => <div key={id} className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-[#17233D]">{label}</label>
      <div className="relative">
        <input id={id} type={visible ? "text" : "password"} autoComplete="new-password" value={value} onChange={(event) => { setter(event.target.value); setError(null); }} className={inputClass} />
        {id === "new-password" && <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible((current) => !current)} className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8F9FC]">{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>}
      </div>
      {id === "new-password" && <div aria-live="polite" className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-xs"><span className="font-medium text-[#64748B]">Password strength</span><span className={cn("font-bold", strength === "Strong" ? "text-emerald-700" : strength === "Medium" ? "text-amber-700" : "text-red-600")}>{strength}</span></div>
        <div className="grid grid-cols-3 gap-1" aria-hidden="true">{[1, 2, 3].map((part) => <span key={part} className={cn("h-1.5 rounded-full", score >= (part === 1 ? 1 : part === 2 ? 3 : 5) ? strength === "Strong" ? "bg-emerald-500" : strength === "Medium" ? "bg-amber-500" : "bg-red-400" : "bg-slate-200")} />)}</div>
        <ul className="grid gap-1 rounded-xl bg-[#F8F9FC] p-3 text-xs text-[#64748B] sm:grid-cols-2">{requirements.map(([text, met]) => <li key={text} className={cn(met ? "text-emerald-700" : "")}>• {text}</li>)}</ul>
      </div>}
    </div>)}
    <button type="submit" disabled={submitting || !schema.safeParse({ newPassword: password, confirmPassword }).success} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F36F21] px-4 text-sm font-semibold text-white hover:bg-[#E66115] disabled:cursor-not-allowed disabled:opacity-50">{submitting && <Loader2 className="h-4 w-4 animate-spin" />}Reset password</button>
  </form>;
}

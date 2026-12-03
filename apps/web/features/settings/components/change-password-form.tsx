"use client";

import * as React from "react";
import { useForm, useWatch, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useChangePassword } from "../hooks/use-student-settings";

const schema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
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
}).refine((values) => values.newPassword !== values.currentPassword, {
  path: ["newPassword"], message: "Choose a password different from your current one.",
});

type Values = z.infer<typeof schema>;
const inputClass = "h-11 w-full rounded-xl border border-[#DCE2E9] bg-white px-3.5 pr-11 text-sm text-[#17233D] outline-none transition focus:border-[#F36B21] focus:ring-4 focus:ring-[#F36B21]/10";

function PasswordField({ id, label, error, autoComplete, registration }: {
  id: string; label: string; error?: string; autoComplete: string; registration: UseFormRegisterReturn;
}) {
  const [visible, setVisible] = React.useState(false);
  return <div className="space-y-1.5">
    <label htmlFor={id} className="text-sm font-semibold text-[#17233D]">{label}</label>
    <div className="relative">
      <input id={id} type={visible ? "text" : "password"} autoComplete={autoComplete} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} className={cn(inputClass, error && "border-red-400")} {...registration} />
      <button type="button" onClick={() => setVisible((current) => !current)} aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8F9FC] hover:text-[#17233D]">
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
    {error && <p id={`${id}-error`} className="text-xs font-medium text-red-600">{error}</p>}
  </div>;
}

export function ChangePasswordForm({ onDone }: { onDone: () => void }) {
  const { setAuth, user } = useAuth();
  const changePassword = useChangePassword();
  const { register, handleSubmit, setError, control, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), mode: "onTouched" });
  const newPassword = useWatch({ control, name: "newPassword" }) ?? "";
  const emailName = user?.email?.split("@")[0]?.toLowerCase() ?? "";
  const checks = [newPassword.length >= 12 && newPassword.length <= 128, /[A-Z]/.test(newPassword), /[a-z]/.test(newPassword), /[0-9]/.test(newPassword), /[^A-Za-z0-9]/.test(newPassword), !emailName || !newPassword.toLowerCase().includes(emailName)];
  const score = checks.filter(Boolean).length;
  const strength = !newPassword || score < 4 ? "Weak" : score < 6 ? "Medium" : "Strong";
  const onSubmit = (values: Values) => {
    if (emailName && values.newPassword.toLowerCase().includes(emailName)) {
      setError("newPassword", { message: "Do not include the name part of your email address." });
      return;
    }
    return changePassword.mutate(
      { currentPassword: values.currentPassword, newPassword: values.newPassword },
      {
      onSuccess: async ({ accessToken }) => {
        await setAuth(accessToken);
        toast.success("Password updated. Other active sessions were signed out.");
        onDone();
      },
      onError: (error) => {
        const message = error instanceof ApiError ? error.message : "Could not change your password. Please try again.";
        if (/current password/i.test(message)) setError("currentPassword", { message });
        else if (/password/i.test(message)) setError("newPassword", { message });
        else toast.error(message);
      },
      },
    );
  };

  const requirements: [string, boolean][] = [
    ["12–128 characters", checks[0]],
    ["Uppercase and lowercase letters", checks[1] && checks[2]],
    ["At least one number", checks[3]],
    ["At least one special character", checks[4]],
    ["Does not include your email name", checks[5]],
  ];

  return <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-3 grid gap-4 rounded-xl border border-[#E3E8EF] bg-white p-4 sm:grid-cols-2">
    <PasswordField id="currentPassword" label="Current password" autoComplete="current-password" error={errors.currentPassword?.message} registration={register("currentPassword")} />
    <div className="space-y-3">
      <PasswordField id="newPassword" label="New password" autoComplete="new-password" error={errors.newPassword?.message} registration={register("newPassword")} />
      <div aria-live="polite" className="space-y-2">
        <div className="flex items-center justify-between text-xs"><span className="font-medium text-[#64748B]">Password strength</span><span className={cn("font-bold", strength === "Strong" ? "text-emerald-700" : strength === "Medium" ? "text-amber-700" : "text-red-600")}>{strength}</span></div>
        <div className="grid grid-cols-3 gap-1" aria-hidden="true">{[1, 2, 3].map((part) => <span key={part} className={cn("h-1.5 rounded-full", score >= (part === 1 ? 2 : part === 2 ? 4 : 6) ? (strength === "Strong" ? "bg-emerald-500" : strength === "Medium" ? "bg-amber-500" : "bg-red-400") : "bg-slate-200")} />)}</div>
      </div>
    </div>
    <PasswordField id="confirmPassword" label="Confirm new password" autoComplete="new-password" error={errors.confirmPassword?.message} registration={register("confirmPassword")} />
    <div className="rounded-xl bg-[#F8F9FC] p-3 sm:col-span-2">
      <p className="mb-2 text-xs font-semibold text-[#17233D]">Password requirements</p>
      <ul className="grid gap-1 text-xs sm:grid-cols-2">{requirements.map(([label, met]) => <li key={label} className={cn("flex items-center gap-2", met ? "text-emerald-700" : "text-[#64748B]")}><span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", met ? "bg-emerald-500" : "bg-slate-300")} />{label}</li>)}</ul>
    </div>
    <div className="flex flex-wrap gap-2 sm:col-span-2">
      <button type="submit" disabled={changePassword.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F36B21] px-4 text-sm font-semibold text-white transition hover:bg-[#DD5B18] disabled:opacity-60">
        {changePassword.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Update password
      </button>
      <button type="button" onClick={onDone} disabled={changePassword.isPending} className="h-10 rounded-xl border border-[#DCE2E9] px-4 text-sm font-semibold text-[#526176] hover:bg-[#F8F9FC] disabled:opacity-60">Cancel</button>
    </div>
  </form>;
}

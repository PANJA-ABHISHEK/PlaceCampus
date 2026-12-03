import * as React from "react";
import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = {
  title: "Reset password | PlaceCampus",
  referrer: "no-referrer",
};

export default function ResetPasswordPage() {
  return <React.Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-slate-100" aria-label="Loading reset form" />}><ResetPasswordForm /></React.Suspense>;
}

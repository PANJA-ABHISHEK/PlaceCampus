"use client";

import * as React from "react";
import Link from "next/link";
import { KeyRound, ShieldCheck } from "lucide-react";
import { SettingsSection } from "./settings-ui";
import { ChangePasswordForm } from "./change-password-form";

/** One password and recovery section shared by every existing role settings route. */
export function SharedPasswordSettings() {
  const [changingPassword, setChangingPassword] = React.useState(false);

  return (
    <SettingsSection
      id="password-security"
      icon={ShieldCheck}
      title="Password & Security"
      description="Manage your sign-in password and account security."
    >
      <div className="flex flex-col gap-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E5] text-[#F36B21]">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#17233D]">Change password</p>
            <p className="mt-0.5 text-sm text-[#64748B]">Use a strong password you have not used here before.</p>
          </div>
        </div>
        {!changingPassword && (
          <button
            type="button"
            onClick={() => setChangingPassword(true)}
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#F36B21] px-4 text-sm font-semibold text-white transition hover:bg-[#DD5B18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/40 focus-visible:ring-offset-2"
          >
            Change password
          </button>
        )}
      </div>
      {changingPassword && <ChangePasswordForm onDone={() => setChangingPassword(false)} />}
      <div className="mt-2 flex flex-col gap-1 border-t border-[#E8ECF1] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#64748B]">Forgot your current password or need to recover access?</p>
        <Link href="/forgot-password" className="w-fit rounded-lg px-2 py-1 text-sm font-semibold text-[#D85D18] hover:bg-[#FFF0E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/40">
          Reset password
        </Link>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-[#64748B]">
        Passwords must be 12–128 characters and include uppercase and lowercase letters, a number, and a special character. Changing your password signs out your other active sessions.
      </p>
    </SettingsSection>
  );
}

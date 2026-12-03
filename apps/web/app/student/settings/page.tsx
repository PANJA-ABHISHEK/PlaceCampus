"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bell,
  CircleAlert,
  Loader2,
  LogOut,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import type {
  StudentNotificationPreferences,
  StudentPrivacyPreferences,
  UpdateStudentPreferencesDto,
} from "@placecampus/shared-types";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  useStudentSettings,
  useUpdatePreferences,
} from "@/features/settings/hooks/use-student-settings";
import {
  SettingsPageHeader,
  SettingsSectionNav,
  SettingsSection,
  SettingsAccountProfile,
  SwitchRow,
  settingsCard,
} from "@/features/settings/components/settings-ui";
import { SharedPasswordSettings } from "@/features/settings/components/shared-password-settings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const NOTIFICATION_ROWS: {
  key: keyof StudentNotificationPreferences;
  label: string;
  description: string;
}[] = [
  { key: "email", label: "Email notifications", description: "Also send these updates to your email address." },
  { key: "driveAnnouncements", label: "Placement drive announcements", description: "When a new placement drive is published." },
  { key: "applicationUpdates", label: "Application status updates", description: "When you apply, and when a recruiter moves your application." },
  { key: "assessmentUpdates", label: "Assessment results", description: "When an assessment you took has been evaluated." },
  { key: "interviewUpdates", label: "Interview notifications", description: "Mock interviews scheduled, cancelled, or given feedback." },
];

const PRIVACY_LINKS: {
  key: Exclude<keyof StudentPrivacyPreferences, "shareProfileLinks">;
  label: string;
  description: string;
}[] = [
  { key: "showLinkedin", label: "LinkedIn profile", description: "Show your LinkedIn URL to recruiters." },
  { key: "showGithub", label: "GitHub profile", description: "Show your GitHub URL to recruiters." },
  { key: "showPortfolio", label: "Portfolio website", description: "Show your portfolio URL to recruiters." },
];

const SECTIONS = [
  { id: "account", label: "Account Profile" },
  { id: "password-security", label: "Security & Password" },
  { id: "notifications", label: "Notifications" },
  { id: "privacy", label: "Privacy & Data" },
  { id: "account-actions", label: "Account actions" },
];

function formatDate(value?: string) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
    : undefined;
}

export default function StudentSettingsPage() {
  const router = useRouter();
  const { clearAuth } = useAuth();
  const settingsQuery = useStudentSettings();
  const updatePreferences = useUpdatePreferences();
  const [confirmLogout, setConfirmLogout] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);

  const settings = settingsQuery.data;
  const prefs = settings?.preferences;

  const save = (dto: UpdateStudentPreferencesDto, successMessage: string) =>
    updatePreferences.mutate(dto, {
      onSuccess: () => toast.success(successMessage),
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : "Could not save your settings. Please try again."),
    });

  const onLogout = async () => {
    setLoggingOut(true);
    await clearAuth();
    router.replace("/login");
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 pb-8">
      <SettingsPageHeader description="Manage your account, notifications and privacy." />

      {settingsQuery.isLoading ? (
        <div className="space-y-6" aria-busy="true">
          <span className="sr-only">Loading settings…</span>
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-[220px] rounded-2xl" />
          ))}
        </div>
      ) : settingsQuery.isError || !settings || !prefs ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50/60 px-6 py-12 text-center dark:border-red-500/30 dark:bg-red-500/10">
          <CircleAlert className="h-8 w-8 text-red-600" aria-hidden="true" />
          <div>
            <p className="font-semibold text-red-900 dark:text-red-200">We couldn&apos;t load your settings</p>
            <p className="mt-1 text-sm text-red-800/80 dark:text-red-200/80">
              {settingsQuery.error instanceof Error ? settingsQuery.error.message : "Please try again."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => settingsQuery.refetch()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-7">
          {/* Section index (sticky on desktop, scrollable chips on mobile) */}
          <SettingsSectionNav items={SECTIONS} />

          <div className="min-w-0 space-y-6">
            {/* A. Account */}
            <SettingsAccountProfile
              fullName={settings.account.fullName}
              email={settings.account.email}
              role="Student"
              department={settings.account.department}
              editHref="/student/profile"
              fields={[
                { label: "Registration number", value: settings.account.registrationNumber },
                { label: "University", value: settings.account.university },
                { label: "Programme", value: settings.account.program },
                { label: "Batch", value: settings.account.batch },
                { label: "Graduation year", value: settings.account.graduationYear },
                { label: "Member since", value: formatDate(settings.account.createdAt) },
              ]}
              managedNote="You can update your phone number, bio and profile links from Edit profile. For corrections to institution-managed account details, contact your placement office."
            />

            <SharedPasswordSettings />

            {/* B. Notifications */}
            <SettingsSection
              id="notifications"
              icon={Bell}
              title="Notification preferences"
              description="Choose which updates reach your notification inbox. Changes save instantly."
              delay={60}
            >
              <div className="divide-y divide-[hsl(var(--border)/0.8)]">
                {NOTIFICATION_ROWS.map((row) => (
                  <SwitchRow
                    key={row.key}
                    id={`notif-${row.key}`}
                    label={row.label}
                    description={row.description}
                    checked={prefs.notifications[row.key]}
                    note={
                      row.key === "email" && !settings.emailDeliveryAvailable
                        ? "Email delivery isn't enabled on PlaceCampus yet. Your choice is saved and applies once it is."
                        : undefined
                    }
                    onCheckedChange={(value) =>
                      save(
                        { notifications: { [row.key]: value } },
                        `${row.label} ${value ? "turned on" : "turned off"}`,
                      )
                    }
                  />
                ))}
              </div>
              <p className="pt-2 text-xs text-[hsl(var(--muted-foreground))]">
                Evidence review results and mentor changes are always delivered.
              </p>
            </SettingsSection>

            {/* C. Privacy */}
            <SettingsSection
              id="privacy"
              icon={ShieldCheck}
              title="Privacy"
              description="Control which of your personal links recruiters can see."
              delay={120}
            >
              <div className="divide-y divide-[hsl(var(--border)/0.8)]">
                <SwitchRow
                  id="privacy-share"
                  label="Share profile links with recruiters"
                  description="When off, recruiters never see your LinkedIn, GitHub or portfolio links."
                  checked={prefs.privacy.shareProfileLinks}
                  onCheckedChange={(value) =>
                    save(
                      { privacy: { shareProfileLinks: value } },
                      value ? "Profile links can be shared with recruiters" : "Profile links hidden from recruiters",
                    )
                  }
                />
                <div className={cn("pl-0 sm:pl-4", !prefs.privacy.shareProfileLinks && "opacity-60")}>
                  {PRIVACY_LINKS.map((row) => (
                    <SwitchRow
                      key={row.key}
                      id={`privacy-${row.key}`}
                      label={row.label}
                      description={row.description}
                      checked={prefs.privacy.shareProfileLinks && prefs.privacy[row.key]}
                      disabled={!prefs.privacy.shareProfileLinks}
                      onCheckedChange={(value) =>
                        save(
                          { privacy: { [row.key]: value } },
                          `${row.label} ${value ? "visible to" : "hidden from"} recruiters`,
                        )
                      }
                    />
                  ))}
                </div>
              </div>
              <p className="pt-2 text-xs text-[hsl(var(--muted-foreground))]">
                Recruiters only ever see candidates for drives your placement office has shared with them. Your
                name, academic details and skill match are shared under your institution&apos;s placement policy.
              </p>
            </SettingsSection>

            {/* D. Account actions */}
            <SettingsSection
              id="account-actions"
              icon={LogOut}
              title="Account actions"
              description="Sign out of PlaceCampus on this device."
              delay={180}
            >
              <div className="flex flex-col gap-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                  Student accounts are created and closed by your institution, so they can&apos;t be deleted
                  here. Contact your placement office to deactivate your account.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmLogout(true)}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 dark:border-red-500/40 dark:text-red-400"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Log out
                </button>
              </div>
            </SettingsSection>
          </div>
        </div>
      )}

      <Dialog open={confirmLogout} onOpenChange={(open) => !loggingOut && setConfirmLogout(open)}>
        <DialogContent className={cn(settingsCard, "max-w-md")}>
          <DialogHeader>
            <DialogTitle>Log out of PlaceCampus?</DialogTitle>
            <DialogDescription>You&apos;ll need your email and password to sign in again.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setConfirmLogout(false)}
              disabled={loggingOut}
              className="h-10 rounded-xl px-4 text-sm font-semibold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onLogout}
              disabled={loggingOut}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {loggingOut && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Log out
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

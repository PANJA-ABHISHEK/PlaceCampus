"use client";

import { useAuth } from "@/features/auth/components/auth-provider";
import {
  SettingsAccountProfile,
  SettingsPageHeader,
  SettingsSectionNav,
  SettingsNotificationLinkSection,
} from "@/features/settings/components/settings-ui";
import { SharedPasswordSettings } from "@/features/settings/components/shared-password-settings";

const sections = [
  { id: "account", label: "Account Profile" },
  { id: "password-security", label: "Security & Password" },
  { id: "notifications", label: "Notifications" },
];

export default function AdminSettingsPage() {
  const { user } = useAuth();

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 pb-8">
      <SettingsPageHeader description="Review your administrator profile and manage your account security." />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-7">
        <SettingsSectionNav items={sections} />
        <div className="min-w-0 space-y-5">
          <SettingsAccountProfile
            fullName={user?.fullName}
            email={user?.email}
            role="Administrator"
            designation={user?.designation}
            department={user?.department}
            managedNote="Administrator access and profile details are managed by your institution. Contact your system owner to request a correction."
          />
          <SharedPasswordSettings />
          <SettingsNotificationLinkSection href="/admin/notifications" description="Important platform activity, user and placement alerts are available in your notification inbox." />
        </div>
      </div>
    </div>
  );
}

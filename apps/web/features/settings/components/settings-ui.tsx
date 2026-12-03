"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bell,
  BriefcaseBusiness,
  ChevronRight,
  CircleUserRound,
  Eye,
  LockKeyhole,
  Settings,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const settingsCard =
  "rounded-2xl border border-[#E3E8EF] bg-white shadow-sm";

export function SettingsPageHeader({ description }: { description: string }) {
  return (
    <header className="relative overflow-hidden rounded-[24px] border border-[#E5EAF0] bg-white px-5 py-6 shadow-[0_12px_32px_-28px_rgba(23,35,61,0.3)] sm:px-7 sm:py-7">
      <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-1/3 bg-gradient-to-l from-[#FFF4EC] to-transparent sm:block" />
      <div className="relative flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF0E5] text-[#F36B21] ring-1 ring-[#F36B21]/10">
          <Settings className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F36B21]">Workspace</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#17233D] sm:text-[28px]">Settings</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#64748B]">{description}</p>
        </div>
      </div>
    </header>
  );
}

const sectionIcons: Record<string, React.ElementType> = {
  account: CircleUserRound,
  "password-security": LockKeyhole,
  notifications: Bell,
  privacy: Eye,
  "privacy-data": ShieldCheck,
  "account-actions": UserRound,
};

export function SettingsSectionNav({ items }: { items: { id: string; label: string }[] }) {
  const [activeId, setActiveId] = React.useState(items[0]?.id ?? "");

  React.useEffect(() => {
    const targets = items.map(({ id }) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (!targets.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: "-18% 0px -68% 0px", threshold: [0, 0.1, 0.5] },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav aria-label="Settings sections" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
      <p className="mb-2 hidden px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#97A2B1] lg:block">Settings menu</p>
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:rounded-2xl lg:border lg:border-[#E5EAF0] lg:bg-white lg:p-2 lg:shadow-sm">
        {items.map((item) => {
          const Icon = sectionIcons[item.id] ?? BriefcaseBusiness;
          const active = activeId === item.id;
          return (
            <li key={item.id} className="shrink-0">
              <a
                href={`#${item.id}`}
                aria-current={active ? "location" : undefined}
                onClick={() => setActiveId(item.id)}
                className={cn(
                  "group relative flex min-h-10 items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/40 lg:border-transparent",
                  active
                    ? "border-[#F8D3BE] bg-[#FFF4EC] text-[#C94F13] lg:border-[#FBE0D0]"
                    : "border-[#E5EAF0] bg-white text-[#617086] hover:border-[#F8D3BE] hover:bg-[#FFFAF6] hover:text-[#17233D] lg:bg-transparent",
                )}
              >
                {active && <span aria-hidden="true" className="absolute inset-y-2 left-0 hidden w-[3px] rounded-r bg-[#F36B21] lg:block" />}
                <Icon className={cn("h-4 w-4 shrink-0", active ? "text-[#F36B21]" : "text-[#8A97A8] group-hover:text-[#17233D]")} aria-hidden="true" />
                <span className="whitespace-nowrap">{item.label}</span>
                <ChevronRight className={cn("ml-auto hidden h-3.5 w-3.5 lg:block", active ? "text-[#F36B21]" : "text-transparent")} aria-hidden="true" />
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SettingsSection({
  id,
  icon: Icon,
  title,
  description,
  children,
  delay = 0,
}: {
  id: string;
  icon: React.ElementType;
  title: string;
  description: string;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(settingsCard, "scroll-mt-24 p-5 shadow-[0_12px_32px_-30px_rgba(23,35,61,0.32)] transition-shadow hover:shadow-[0_16px_36px_-30px_rgba(23,35,61,0.36)] sm:p-6")}
      style={{ "--pc-delay": `${delay}ms` } as React.CSSProperties}
    >
      <header className="flex items-start gap-3 border-b border-[hsl(var(--border)/0.8)] pb-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E5] text-[#F36B21] ring-1 ring-[#F36B21]/10">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id={`${id}-title`} className="text-base font-bold text-[#17233D]">
            {title}
          </h2>
        <p className="text-sm text-[#64748B]">{description}</p>
        </div>
      </header>
      <div className="pt-2">{children}</div>
    </section>
  );
}

export function SettingsAccountProfile({
  fullName,
  email,
  role,
  designation,
  department,
  fields = [],
  managedNote,
  editHref,
}: {
  fullName?: string;
  email?: string;
  role: string;
  designation?: string;
  department?: string;
  fields?: { label: string; value?: React.ReactNode }[];
  managedNote?: string;
  editHref?: string;
}) {
  const initials = (fullName || role)
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <SettingsSection id="account" icon={CircleUserRound} title="Account profile" description="Your profile information and organization details.">
      <div className="flex flex-col gap-4 border-b border-[#EDF0F4] py-2 sm:flex-row sm:items-center">
        <span role="img" aria-label={`${fullName || role} avatar`} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#17233D] text-base font-bold text-white ring-4 ring-[#F1F4F8]">
          {initials || "PC"}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-bold text-[#17233D]">{fullName || "Account holder"}</h3>
          <p className="mt-0.5 truncate text-sm text-[#64748B]">{email || "Email not available"}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-full bg-[#FFF0E5] px-2.5 py-1 text-[11px] font-bold text-[#C94F13]">{role}</span>
            {designation && <span className="rounded-full bg-[#F3F5F8] px-2.5 py-1 text-[11px] font-semibold text-[#526176]">{designation}</span>}
          </div>
        </div>
        {editHref && <Link href={editHref} className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-[#DDE4EC] bg-white px-3.5 text-sm font-semibold text-[#34445A] transition hover:border-[#F3B58F] hover:bg-[#FFFAF6] hover:text-[#C94F13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/40">Edit profile</Link>}
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 py-4 sm:grid-cols-2 xl:grid-cols-3">
        <DetailItem label="Role" value={role} />
        {department && <DetailItem label="Department" value={department} />}
        {designation && <DetailItem label="Designation" value={designation} />}
        {fields.map(({ label, value }) => <DetailItem key={label} label={label} value={value} />)}
      </dl>
      {managedNote && <p className="border-t border-[#EDF0F4] pt-3 text-xs leading-5 text-[#718096]">{managedNote}</p>}
    </SettingsSection>
  );
}

export function SettingsNotificationLinkSection({ href, description }: { href: string; description: string }) {
  return (
    <SettingsSection id="notifications" icon={Bell} title="Notifications" description="Stay current with the activity that matters to you.">
      <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm leading-6 text-[#64748B]">{description}</p>
        <Link href={href} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F36B21] px-4 text-sm font-semibold text-white transition hover:bg-[#DD5B18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/40 focus-visible:ring-offset-2">
          Open notifications <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </SettingsSection>
  );
}

/** Accessible on/off switch (role="switch"). */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  labelledBy,
  describedBy,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  labelledBy: string;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-[#F36B21]" : "bg-slate-300",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200",
          checked ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

export function SwitchRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  note,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  note?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm font-semibold text-[#17233D]">
          {label}
        </p>
        <p id={`${id}-desc`} className="text-sm text-[#64748B]">
          {description}
        </p>
        {note && (
          <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">{note}</p>
        )}
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        labelledBy={`${id}-label`}
        describedBy={`${id}-desc`}
      />
    </div>
  );
}

export function DetailItem({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-[#64748B]">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-semibold text-[#17233D]">
        {value ?? <span className="font-normal text-[#64748B]">Not set</span>}
      </dd>
    </div>
  );
}

'use client';

import * as React from 'react';
import { Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FacultyPageHeader } from '@/features/faculty/components/faculty-page-header';

export const workspaceCard =
  'rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-18px_rgba(15,23,42,0.18)]';

export function WorkspaceHeading({
  title,
  description,
  action,
  demo = true,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  demo?: boolean;
}) {
  return <FacultyPageHeader title={title} description={description} action={action} demo={demo} />;
}

export function WorkspaceKpi({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'orange',
}: {
  label: string;
  value: string | number;
  detail?: string;
  icon: React.ElementType;
  tone?: 'orange' | 'green' | 'blue' | 'red';
}) {
  const toneClass = {
    orange: 'bg-orange-50 text-[#F26B21]',
    green: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-sky-50 text-sky-600',
    red: 'bg-rose-50 text-rose-600',
  }[tone];
  return (
    <article className={cn(workspaceCard, 'p-4 sm:p-5')}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-[#64748B] sm:text-sm">{label}</p>
        <span
          className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', toneClass)}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-extrabold tabular-nums text-[#0B1F44]">{value}</p>
      {detail && <p className="mt-1 text-xs text-[#64748B]">{detail}</p>}
    </article>
  );
}

export function StatusPill({
  children,
  tone = 'slate',
}: {
  children: React.ReactNode;
  tone?: 'green' | 'amber' | 'red' | 'blue' | 'slate';
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold',
        {
          green: 'bg-emerald-50 text-emerald-700',
          amber: 'bg-amber-50 text-amber-800',
          red: 'bg-rose-50 text-rose-700',
          blue: 'bg-sky-50 text-sky-700',
          slate: 'bg-slate-100 text-slate-600',
        }[tone],
      )}
    >
      {children}
    </span>
  );
}

export function DownloadCsv({
  filename,
  rows,
  label = 'Export CSV',
}: {
  filename: string;
  rows: Record<string, string | number | boolean | null | undefined>[];
  label?: string;
}) {
  const download = () => {
    if (!rows.length) return;
    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [
      headers.map(quote).join(','),
      ...rows.map((row) => headers.map((key) => quote(row[key])).join(',')),
    ].join('\r\n');
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return (
    <button
      type="button"
      onClick={download}
      disabled={!rows.length}
      className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm font-semibold text-[#0B1F44] hover:border-orange-300 hover:text-[#E95E00] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Download className="h-4 w-4" />
      {label}
    </button>
  );
}

export function EmptyPanel({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="font-semibold text-[#0B1F44]">{title}</p>
      <p className="mt-1 text-sm text-[#64748B]">{detail}</p>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5 text-xs font-bold text-[#334155]">
      {label}
      {children}
    </label>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        'h-10 w-full rounded-xl border border-[#D9E0E9] bg-white px-3 text-sm font-normal text-[#0B1F44] outline-none placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100',
        props.className,
      )}
    />
  );
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        'w-full rounded-xl border border-[#D9E0E9] bg-white px-3 py-2.5 text-sm font-normal text-[#0B1F44] outline-none placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100',
        props.className,
      )}
    />
  );
}

export function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        'h-10 w-full rounded-xl border border-[#D9E0E9] bg-white px-3 text-sm font-normal text-[#0B1F44] outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100',
        props.className,
      )}
    />
  );
}

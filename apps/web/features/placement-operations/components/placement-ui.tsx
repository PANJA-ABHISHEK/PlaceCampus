import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export const placementCard =
  'rounded-2xl border border-[#E6EAF0] bg-white shadow-[0_2px_12px_rgba(16,38,74,0.045)]';

export const placementInput =
  'h-11 w-full rounded-xl border border-[#DCE2EA] bg-white px-3.5 text-sm text-[#10264A] outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-[#FF6B1A] focus:ring-4 focus:ring-[#FF6B1A]/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';

export const placementTableHead =
  'bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]';

export const placementTableRow =
  'border-b border-slate-100 transition-colors last:border-0 hover:bg-[#FAFBFC]';

export function PlacementPageHeader({
  section,
  context,
  title,
  description,
  icon: Icon,
  action,
  className,
}: {
  section: string;
  context?: string;
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-col gap-5 rounded-[28px] border border-[#E1E7EF] bg-white px-5 py-6 shadow-[0_4px_18px_rgba(16,38,74,0.035)] sm:px-7 sm:py-7 lg:flex-row lg:items-center lg:justify-between lg:px-8', className)}>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.17em] text-[#8190A4]">
          <span>Placement Officer</span><span className="mx-2 text-[#C1CAD5]">/</span><span>{section}</span>
        </p>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-[#F15A24]">
          Placement Officer<span className="px-1.5">·</span>{context ?? section}
        </p>
        <h1 className="mt-1.5 text-[30px] font-extrabold leading-tight tracking-[-0.045em] text-[#10264A] sm:text-[34px] lg:text-[36px]">{title}</h1>
        <p className="mt-2 max-w-3xl text-[15px] leading-6 text-[#66758A] sm:text-base">{description}</p>
        {Icon && <span className="sr-only">{section} module</span>}
      </div>
      {action && <div className="flex w-full shrink-0 flex-wrap items-center gap-2 lg:w-auto lg:max-w-[52%] lg:justify-end">{action}</div>}
    </header>
  );
}

export function PlacementStatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase().replaceAll(' ', '_');
  const tone = /ACTIVE|PUBLISHED|SHORTLISTED|SELECTED|ACCEPTED|JOINED|COMPLETED|PASSED|APPROVED/.test(normalized)
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
    : /PENDING|APPLIED|UNDER_REVIEW|DRAFT|SCHEDULED|RELEASED|IN_PROGRESS|HOLD/.test(normalized)
      ? 'bg-amber-50 text-amber-800 ring-amber-600/15'
      : /REJECTED|CANCELLED|FAILED|WITHDRAWN/.test(normalized)
        ? 'bg-rose-50 text-rose-700 ring-rose-600/15'
        : 'bg-slate-100 text-slate-600 ring-slate-500/15';
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', tone)}>
      {status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}
    </span>
  );
}

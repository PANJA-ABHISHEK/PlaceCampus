import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HeroWaves } from '@/components/brand/hero-waves';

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
  highlight,
  description,
  icon: Icon,
  action,
  className,
}: {
  section: string;
  context?: string;
  title: string;
  highlight?: string;
  description: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  const highlightedText = highlight ?? title.split(' ').at(-1) ?? title;
  const titleLead = title.endsWith(highlightedText)
    ? title.slice(0, -highlightedText.length).trimEnd()
    : title;

  return (
    <header className={cn('relative isolate flex min-w-0 flex-col gap-5 overflow-hidden rounded-[28px] border border-[#F3DCCB] bg-[linear-gradient(112deg,#FFFFFF_0%,#FFFAF6_52%,#FFF0E5_100%)] px-5 py-6 shadow-[0_8px_28px_-18px_rgba(23,35,61,0.28)] sm:px-7 sm:py-7 lg:flex-row lg:items-end lg:justify-between lg:gap-8 lg:px-8 lg:py-7', className)}>
      <HeroWaves />
      <span aria-hidden="true" className="pointer-events-none absolute -right-7 -top-9 -z-10 h-36 w-36 rounded-full border border-[#F36F21]/10 sm:h-48 sm:w-48" />
      <span aria-hidden="true" className="pointer-events-none absolute right-8 top-5 -z-10 h-20 w-20 rounded-full bg-[#F36F21]/[0.045] blur-xl sm:right-16 sm:top-8 sm:h-28 sm:w-28" />
      <div className="relative min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D8798] sm:text-[11px]">
          {Icon && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#F36F21]/15 bg-white/85 text-[#F36F21] shadow-sm"><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>}
          <span className="truncate">Placement Officer</span><span aria-hidden="true" className="text-[#F36F21]/60">/</span><span className="truncate">{section}</span>
        </p>
        <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#D95D17] sm:mt-4 sm:text-[11px]">
          Placement Officer<span className="px-1.5 text-[#F36F21]/70">·</span>{context ?? section}
        </p>
        <h1 className="mt-1.5 break-words text-[30px] font-extrabold leading-[1.12] tracking-[-0.045em] text-[#17233D] sm:text-[34px] lg:text-[38px]">
          {titleLead && <>{titleLead} </>}<span className="text-[#F36F21]">{highlightedText}</span>
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#667085] sm:text-[15px]">{description}</p>
      </div>
      {action && <div className="relative flex w-full min-w-0 shrink-0 flex-wrap items-center gap-2 lg:w-auto lg:max-w-[52%] lg:justify-end">{action}</div>}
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

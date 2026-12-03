import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { HeroWaves, lightHeroClassName } from '@/components/brand/hero-waves';
import { cn } from '@/lib/utils';

export function RecruiterPageHeader({
  eyebrow = 'Recruiter workspace',
  title,
  highlight,
  description,
  icon: Icon,
  action,
  className,
}: {
  eyebrow?: string;
  title: string;
  highlight: string;
  description: string;
  icon: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(lightHeroClassName, 'min-w-0 rounded-[28px] px-5 py-5 sm:px-7 sm:py-6 lg:px-8 lg:py-7', className)}>
      <HeroWaves />
      <div className="relative flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
        <div className="min-w-0 flex-1">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-orange-200/70 bg-orange-50/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#E25A00]">
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{eyebrow}</span>
          </span>
          <h1 className="mt-2 max-w-full break-words text-balance text-2xl font-extrabold leading-tight tracking-tight text-[#10264A] sm:text-3xl xl:text-[34px]">
            {title} <span className="text-[#F36F21]">{highlight}</span>
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>
        </div>
        {action && <div className="relative flex w-full min-w-0 flex-wrap items-end gap-2.5 lg:w-auto lg:max-w-[54%] lg:shrink-0 lg:justify-end">{action}</div>}
      </div>
    </section>
  );
}

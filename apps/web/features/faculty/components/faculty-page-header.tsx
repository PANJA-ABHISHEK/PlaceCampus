import type { ReactNode, ElementType } from 'react';
import {
  Activity,
  BookOpenCheck,
  CalendarCheck2,
  ChartNoAxesCombined,
  FileCheck2,
  FileSearch2,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  Settings2,
  Sparkles,
  Target,
  UserRound,
  UsersRound,
  Video,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type FacultyHeaderPreset = { highlight: string; icon: ElementType; artLabel: string };

const PRESETS: Record<string, FacultyHeaderPreset> = {
  'Faculty Dashboard': { highlight: 'Dashboard', icon: LayoutDashboard, artLabel: 'Your faculty workspace' },
  'Student Progress': { highlight: 'Progress', icon: ChartNoAxesCombined, artLabel: 'Progress trends' },
  'Attendance & Engagement': { highlight: 'Engagement', icon: CalendarCheck2, artLabel: 'Attendance overview' },
  'Placement Readiness': { highlight: 'Readiness', icon: Target, artLabel: 'Readiness indicators' },
  'Resources & Tasks': { highlight: 'Tasks', icon: BookOpenCheck, artLabel: 'Learning resources' },
  Announcements: { highlight: 'Announcements', icon: Megaphone, artLabel: 'Faculty announcements' },
  Messages: { highlight: 'Messages', icon: MessageSquareText, artLabel: 'Student conversations' },
  'Reports & Analytics': { highlight: 'Analytics', icon: ChartNoAxesCombined, artLabel: 'Faculty insights' },
  'Evidence Review': { highlight: 'Queue', icon: FileCheck2, artLabel: 'Evidence review checklist' },
  'Review Evidence': { highlight: 'Evidence', icon: FileSearch2, artLabel: 'Evidence inspection' },
  'Mock Interviews': { highlight: 'Interviews', icon: Video, artLabel: 'Interview schedule' },
  'Interview Details': { highlight: 'Details', icon: Video, artLabel: 'Interview information' },
  'My Assigned Students': { highlight: 'Students', icon: UsersRound, artLabel: 'Assigned student cohort' },
  'Student Profile': { highlight: 'Profile', icon: UserRound, artLabel: 'Student profile' },
  Notifications: { highlight: 'Notifications', icon: Activity, artLabel: 'Recent updates' },
  Settings: { highlight: 'Settings', icon: Settings2, artLabel: 'Account preferences' },
};

export function facultyHeaderPreset(title: string): FacultyHeaderPreset {
  return PRESETS[title] ?? { highlight: '', icon: GraduationCap, artLabel: 'Faculty workspace' };
}

export function FacultyPageHeader({
  title,
  description,
  highlightedText,
  section = 'Faculty Workspace',
  action,
  meta,
  demo = false,
  className,
}: {
  title: string;
  description: string;
  highlightedText?: string;
  section?: string;
  action?: ReactNode;
  meta?: ReactNode;
  demo?: boolean;
  className?: string;
}) {
  const preset = facultyHeaderPreset(title);
  const highlight = highlightedText ?? preset.highlight;
  const start = highlight ? title.indexOf(highlight) : -1;
  const Icon = preset.icon;

  return (
    <header className={cn(
      'relative isolate overflow-hidden rounded-[24px] border border-[#FFD8C4] bg-[linear-gradient(112deg,#FFFCFA_0%,#FFF7F2_45%,#FFE5D3_100%)] px-5 py-4 shadow-[0_8px_24px_-20px_rgba(226,90,0,0.38)] sm:px-7 sm:py-5 lg:px-8',
      className,
    )}>
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-24 -z-10 h-56 w-56 rounded-full bg-white/60 blur-2xl" />
      <div className="relative flex min-w-0 flex-col justify-center gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between 2xl:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#FFE7D8] px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#C54D08] sm:text-[11px]">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />{section}
            </span>
            {demo && process.env.NODE_ENV !== 'production' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-200">
                <Sparkles className="h-3 w-3" aria-hidden="true" />Demo data
              </span>
            )}
          </div>
          <h1 className="mt-2 text-[26px] font-extrabold leading-[1.08] tracking-[-0.035em] text-[#10264A] sm:text-[30px] lg:text-[34px]">
            {start >= 0 ? <>{title.slice(0, start)}<span className="text-[#F45B0B]">{title.slice(start, start + highlight.length)}</span>{title.slice(start + highlight.length)}</> : <>{title}{highlight && <span className="text-[#F45B0B]"> {highlight}</span>}</>}
          </h1>
          <p className="mt-1.5 max-w-3xl text-[13px] leading-5 text-[#53657E] sm:text-sm">{description}</p>
          {meta && <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#52647D]">{meta}</div>}
        </div>

        <div className="flex min-w-0 flex-row items-center justify-between gap-3 2xl:shrink-0 2xl:justify-end">
          {action && <div className="min-w-0 flex-1 2xl:flex-none">{action}</div>}
          <HeaderIllustration icon={Icon} label={preset.artLabel} />
        </div>
      </div>
    </header>
  );
}

function HeaderIllustration({ icon: Icon, label }: { icon: ElementType; label: string }) {
  return (
    <div aria-label={label} role="img" className="relative hidden h-[78px] w-[150px] shrink-0 items-center justify-center xl:flex 2xl:h-[86px] 2xl:w-[168px]">
      <span aria-hidden="true" className="absolute bottom-1 left-3 right-1 h-3 rounded-full bg-[#F57536]/15 blur-md" />
      <div aria-hidden="true" className="absolute bottom-2 left-5 h-2 w-24 rounded-md bg-[#F27A32]" />
      <div aria-hidden="true" className="absolute bottom-4 left-8 h-1.5 w-16 rounded-md bg-[#FFD0AE]" />
      <div aria-hidden="true" className="absolute right-3 top-1 h-14 w-14 rounded-full bg-[#FFD4BD]/70" />
      <div className="relative z-10 flex h-[60px] w-[98px] items-center justify-center rounded-[14px] border-[4px] border-[#345DCC] bg-white shadow-[0_8px_16px_-12px_rgba(16,38,74,0.45)] 2xl:h-[66px] 2xl:w-[108px]">
        <div className="absolute left-2 top-2 space-y-1.5" aria-hidden="true">
          <span className="block h-1 w-7 rounded-full bg-[#C8D5E8]" />
          <span className="block h-1 w-10 rounded-full bg-[#DFE7F2]" />
          <span className="block h-1 w-8 rounded-full bg-[#DFE7F2]" />
        </div>
        <span className="ml-6 flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#315ABF] ring-1 ring-blue-100 2xl:h-10 2xl:w-10">
          <Icon className="h-5 w-5 2xl:h-6 2xl:w-6" strokeWidth={1.8} aria-hidden="true" />
        </span>
      </div>
      <span aria-hidden="true" className="absolute right-2 top-3 flex h-7 w-7 items-center justify-center rounded-full border-[4px] border-[#FF6500] bg-white/90 shadow-sm">
        <span className="h-2 w-2 rounded-full bg-[#FF6500]/20" />
      </span>
    </div>
  );
}

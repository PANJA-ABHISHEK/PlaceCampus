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
      'relative isolate overflow-hidden rounded-[24px] border border-[#FFD8C4] bg-[linear-gradient(112deg,#FFFCFA_0%,#FFF7F2_45%,#FFE5D3_100%)] px-5 py-5 shadow-[0_12px_30px_-22px_rgba(226,90,0,0.42)] sm:px-7 sm:py-6 lg:px-10',
      className,
    )}>
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-24 -z-10 h-56 w-56 rounded-full bg-white/60 blur-2xl" />
      <div className="relative flex min-h-[132px] flex-col justify-center gap-5 sm:min-h-[142px] sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#FFE7D8] px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#C54D08]">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />{section}
            </span>
            {demo && process.env.NODE_ENV !== 'production' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-200">
                <Sparkles className="h-3 w-3" aria-hidden="true" />Demo data
              </span>
            )}
          </div>
          <h1 className="mt-3 text-[28px] font-extrabold leading-[1.08] tracking-[-0.035em] text-[#10264A] sm:text-[34px] lg:text-[38px]">
            {start >= 0 ? <>{title.slice(0, start)}<span className="text-[#F45B0B]">{title.slice(start, start + highlight.length)}</span>{title.slice(start + highlight.length)}</> : <>{title}{highlight && <span className="text-[#F45B0B]"> {highlight}</span>}</>}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#53657E] sm:text-[15px]">{description}</p>
          {meta && <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#52647D]">{meta}</div>}
        </div>

        <div className="flex flex-col items-start gap-4 sm:items-end">
          {action}
          <HeaderIllustration icon={Icon} label={preset.artLabel} />
        </div>
      </div>
    </header>
  );
}

function HeaderIllustration({ icon: Icon, label }: { icon: ElementType; label: string }) {
  return (
    <div aria-label={label} role="img" className="relative flex h-[112px] w-[210px] max-w-full shrink-0 items-center justify-center lg:mr-2 lg:h-[126px] lg:w-[238px]">
      <span aria-hidden="true" className="absolute bottom-2 left-5 right-2 h-5 rounded-full bg-[#F57536]/15 blur-md" />
      <div aria-hidden="true" className="absolute bottom-3 left-7 h-3 w-32 rounded-md bg-[#F27A32]" />
      <div aria-hidden="true" className="absolute bottom-6 left-12 h-2 w-24 rounded-md bg-[#FFD0AE]" />
      <div aria-hidden="true" className="absolute right-5 top-2 h-20 w-20 rounded-full bg-[#FFD4BD]/70" />
      <div className="relative z-10 flex h-[82px] w-[132px] items-center justify-center rounded-[18px] border-[5px] border-[#345DCC] bg-white shadow-[0_10px_20px_-12px_rgba(16,38,74,0.45)] lg:h-[90px] lg:w-[144px]">
        <div className="absolute left-3 top-3 space-y-2" aria-hidden="true">
          <span className="block h-1.5 w-9 rounded-full bg-[#C8D5E8]" />
          <span className="block h-1.5 w-14 rounded-full bg-[#DFE7F2]" />
          <span className="block h-1.5 w-11 rounded-full bg-[#DFE7F2]" />
        </div>
        <span className="ml-8 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF3FF] text-[#315ABF] ring-1 ring-blue-100 lg:h-14 lg:w-14">
          <Icon className="h-7 w-7 lg:h-8 lg:w-8" strokeWidth={1.8} aria-hidden="true" />
        </span>
      </div>
      <span aria-hidden="true" className="absolute right-4 top-5 flex h-9 w-9 items-center justify-center rounded-full border-[5px] border-[#FF6500] bg-white/90 shadow-sm">
        <span className="h-2.5 w-2.5 rounded-full bg-[#FF6500]/20" />
      </span>
    </div>
  );
}

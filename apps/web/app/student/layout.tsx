'use client';

import * as React from 'react';
import { useAuth } from '@/features/auth/components/auth-provider';
import { redirect, usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertCircle,
  BadgeCheck,
  Bell,
  BookOpen,
  BrainCircuit,
  Briefcase,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanText,
  Send,
  Settings,
  MessageSquare,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import { UserRole } from '@placecampus/shared-types';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { UserMenu } from '@/components/layout/user-menu';
import { cn } from '@/lib/utils';
import {
  useStudentProfile,
  useStudentProfilePicture,
} from '@/features/student/hooks/use-student-profile';
import { useUnreadMessages } from '@/features/messaging/use-messaging';

const navigationGroups = [
  {
    name: 'Overview',
    items: [{ name: 'Dashboard', href: '/student/dashboard', icon: LayoutDashboard }],
  },
  {
    name: 'Student Profile',
    items: [
      { name: 'Profile', href: '/student/profile', icon: UserRound },
      { name: 'Evidence', href: '/student/evidence', icon: FileCheck2 },
    ],
  },
  {
    name: 'Career Preparation',
    items: [
      { name: 'Skills', href: '/student/skills', icon: BrainCircuit },
      { name: 'Assessments', href: '/student/assessments', icon: ClipboardList },
      { name: 'Interviews', href: '/student/interviews', icon: Video },
      { name: 'Readiness', href: '/student/readiness', icon: ChartNoAxesCombined },
      { name: 'Skill Gaps', href: '/student/gaps', icon: AlertCircle },
      { name: 'AI Resume Analyzer', href: '/student/resume-analyzer', icon: ScanText },
      { name: 'Preparation', href: '/student/preparation', icon: BookOpen },
      { name: 'Assignments', href: '/student/assignments', icon: ClipboardCheck },
    ],
  },
  {
    name: 'Placement Activities',
    items: [
      { name: 'Placement Drives', href: '/student/drives', icon: Briefcase },
      { name: 'Applications', href: '/student/applications', icon: Send },
      { name: 'Offers & Joining', href: '/student/offers', icon: BadgeCheck },
    ],
  },
  {
    name: 'Student Support',
    items: [
      { name: 'Messages', href: '/student/messages', icon: MessageSquare },
      { name: 'Notifications', href: '/student/notifications', icon: Bell },
    ],
  },
  {
    name: 'Account',
    items: [{ name: 'Settings', href: '/student/settings', icon: Settings }],
  },
];

const PAGE_TITLES: [string, string][] = [
  ['/student/dashboard', 'Student Dashboard'],
  ['/student/profile', 'Profile'],
  ['/student/evidence/new', 'Submit Evidence'],
  ['/student/evidence', 'Evidence'],
  ['/student/skills', 'Skills'],
  ['/student/assessments', 'Assessments'],
  ['/student/interviews', 'Interviews'],
  ['/student/readiness', 'Readiness'],
  ['/student/gaps', 'Skill Gaps'],
  ['/student/resume-analyzer', 'AI Resume Analyzer'],
  ['/student/drives', 'Placement Drives'],
  ['/student/applications', 'Applications'],
  ['/student/offers', 'Offers & Joining'],
  ['/student/preparation', 'Preparation'],
  ['/student/assignments', 'Assignments'],
  ['/student/notifications', 'Notifications'],
  ['/student/messages', 'Messages'],
  ['/student/settings', 'Settings'],
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const { user, authenticated, loading, clearAuth } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({
    Overview: true,
    'Student Profile': true,
    'Career Preparation': true,
    'Placement Activities': true,
    'Student Support': true,
    Account: true,
  });
  const pathname = usePathname();
  const router = useRouter();
  const isInterviewRoom = pathname.startsWith('/student/interviews/room/');
  const isAssessmentAttempt =
    pathname.startsWith('/student/assessments/') && pathname.endsWith('/attempt');
  const isStudent = authenticated && user?.role === UserRole.STUDENT;
  const { data: messageUnread } = useUnreadMessages(Boolean(isStudent));
  const isMessages = pathname === '/student/messages';
  const { data: profile } = useStudentProfile(isStudent && !isInterviewRoom);
  const { src: avatarSrc } = useStudentProfilePicture(
    Boolean(isStudent && profile?.profilePictureKey),
  );

  React.useEffect(() => {
    if (!loading && !authenticated) redirect('/login');
    if (!loading && authenticated && user?.role !== UserRole.STUDENT) redirect('/');
  }, [loading, authenticated, user]);

  if (loading || !authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-[#FF6500]" />
      </div>
    );
  }

  // Interview rooms use a full-screen layout without portal chrome.
  if (isInterviewRoom) return user?.role === UserRole.STUDENT ? <>{children}</> : null;

  const title =
    pathname.startsWith('/student/evidence/') && pathname !== '/student/evidence/new'
      ? 'Evidence Details'
      : pathname.startsWith('/student/assessments/')
        ? 'Assessment'
        : pathname.startsWith('/student/applications/')
          ? 'Application Details'
          : (PAGE_TITLES.find(
              ([href]) => pathname === href || pathname.startsWith(`${href}/`),
            )?.[1] ?? 'Student Portal');
  const closeMenu = () => setIsMobileMenuOpen(false);

  const handleLogout = async () => {
    await clearAuth();
    router.replace('/login');
  };

  return (
    <div
      className={cn(
        'flex min-h-screen min-w-0 bg-[#F8FAFC]',
        isMessages && 'h-dvh overflow-hidden',
      )}
    >
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[264px] shrink-0 flex-col border-r border-[#E5E7EB] bg-white transition-transform duration-300 ease-in-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-[#E5E7EB] px-5">
          <Link href="/student/dashboard" aria-label="PlaceCampus student home" onClick={closeMenu}>
            <Image
              src="/images/placecampus-logo-trimmed.png"
              alt="PlaceCampus"
              width={1200}
              height={269}
              priority
              className="h-auto w-[150px]"
            />
          </Link>
          <button
            type="button"
            onClick={closeMenu}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav
          aria-label="Student navigation"
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4"
        >
          {navigationGroups.map((group) => {
            const isOpen = expanded[group.name];
            return (
              <section key={group.name}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded((current) => ({ ...current, [group.name]: !isOpen }))}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-[10px] font-extrabold uppercase tracking-[0.13em] text-slate-400 transition-colors hover:text-[#0B1F44] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                >
                  {group.name}
                  <ChevronDown
                    className={cn('h-3.5 w-3.5 transition-transform', isOpen && 'rotate-180')}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="mt-1 space-y-0.5">
                    {group.items.map((item) => {
                      const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                      return (
                        <Link
                          key={item.name}
                          href={item.href}
                          onClick={closeMenu}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'flex min-w-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300',
                            active
                              ? 'bg-[#FF6500] font-semibold text-white shadow-[0_8px_18px_-12px_rgba(255,101,0,0.8)]'
                              : 'text-[#10264A]/80 hover:bg-[#FFF1E8] hover:text-[#10264A]',
                          )}
                        >
                          <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                          <span className="min-w-0 truncate">{item.name}</span>
                          {item.href === '/student/messages' &&
                            (messageUnread?.unreadCount ?? 0) > 0 && (
                              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF6500] px-1 text-[10px] font-bold text-white">
                                {messageUnread?.unreadCount}
                              </span>
                            )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-[#E5E7EB] p-3">
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-semibold text-[#B54735] transition hover:bg-[#FFF3F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
          >
            <LogOut className="h-[17px] w-[17px]" aria-hidden="true" />
            Logout
          </button>
        </div>
      </aside>

      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0B1F44]/25 lg:hidden"
          onClick={closeMenu}
          aria-hidden="true"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 min-w-0 items-center gap-3 border-b border-[#E5E7EB] bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={isMobileMenuOpen}
            className="-ml-1 rounded-lg p-2 text-[#0B1F44] transition-colors hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <p className="min-w-0 flex-1 truncate text-lg font-bold text-[#0B1F44] sm:text-2xl">
            {title}
          </p>
          <NotificationBell inboxHref="/student/notifications" variant="link" />
          <span aria-hidden="true" className="hidden h-8 w-px bg-[#E5E7EB] sm:block" />
          <UserMenu
            name={user?.fullName || 'Student'}
            roleLabel="Student"
            profileHref="/student/profile"
            profileLabel="View Profile"
            switchRoleHref={(user?.roles?.length ?? 0) > 1 ? '/select-role' : undefined}
            avatarSrc={avatarSrc}
            compact
            onLogout={handleLogout}
          />
        </header>

        <main
          className={cn(
            'min-w-0 flex-1',
            isMessages
              ? 'flex h-[calc(100dvh-56px)] min-h-0 overflow-hidden p-2 sm:p-3 lg:p-4'
              : isAssessmentAttempt
                ? 'p-2 sm:p-3 lg:flex lg:h-[calc(100dvh-56px)] lg:min-h-0 lg:overflow-hidden lg:p-4'
                : 'p-4 sm:p-6 lg:p-8',
          )}
        >
          <div
            className={cn(
              'mx-auto w-full max-w-[1400px]',
              isAssessmentAttempt && 'lg:h-full lg:max-w-[1200px]',
              isMessages && 'flex h-full min-h-0 max-w-[1400px] flex-col',
            )}
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

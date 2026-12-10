'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { redirect, usePathname, useRouter } from 'next/navigation';
import {
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  Video,
  X,
  ChevronDown,
  Target,
  Megaphone,
  MessageSquare,
  ChartNoAxesCombined,
  ClipboardList,
} from 'lucide-react';
import { UserRole } from '@placecampus/shared-types';
import { useAuth } from '@/features/auth/components/auth-provider';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { UserMenu } from '@/components/layout/user-menu';
import { cn } from '@/lib/utils';
import { FacultyWorkspaceProvider } from '@/features/faculty/workspace/workspace-store';

const navigationGroups = [
  {
    name: 'Overview',
    items: [{ name: 'Dashboard', href: '/faculty/dashboard', icon: LayoutDashboard }],
  },
  {
    name: 'Student Management',
    items: [
      { name: 'My Students', href: '/faculty/students', icon: Users },
      { name: 'Student Progress', href: '/faculty/progress', icon: ChartNoAxesCombined },
      { name: 'Placement Readiness', href: '/faculty/readiness', icon: Target },
    ],
  },
  {
    name: 'Placement Activities',
    items: [
      { name: 'Evidence Review', href: '/faculty/reviews', icon: FileCheck2 },
      { name: 'Interviews', href: '/faculty/interviews', icon: Video },
    ],
  },
  {
    name: 'Assessment Management',
    items: [
      { name: 'Create Assessment', href: '/faculty/assessments/new', icon: ClipboardList },
      { name: 'Student Submissions', href: '/faculty/assessments?view=submissions', icon: ClipboardList },
    ],
  },
  {
    name: 'Student Support',
    items: [
      { name: 'Announcements', href: '/faculty/announcements', icon: Megaphone },
      { name: 'Messages', href: '/faculty/messages', icon: MessageSquare },
    ],
  },
  {
    name: 'Insights',
    items: [{ name: 'Reports & Analytics', href: '/faculty/reports', icon: ChartNoAxesCombined }],
  },
  { name: 'Settings', items: [{ name: 'Settings', href: '/faculty/settings', icon: Settings }] },
];

const PAGE_TITLES: [string, string][] = [
  ['/faculty/dashboard', 'Faculty Dashboard'],
  ['/faculty/assessments', 'Assessment Management'],
  ['/faculty/reviews', 'Evidence Review'],
  ['/faculty/interviews', 'Interviews'],
  ['/faculty/students', 'My Students'],
  ['/faculty/progress', 'Student Progress'],
  ['/faculty/readiness', 'Placement Readiness'],
  ['/faculty/resources', 'Resources & Tasks'],
  ['/faculty/announcements', 'Announcements'],
  ['/faculty/messages', 'Messages'],
  ['/faculty/reports', 'Reports & Analytics'],
  ['/faculty/notifications', 'Notifications'],
  ['/faculty/settings', 'Settings'],
];

export default function FacultyLayout({ children }: { children: React.ReactNode }) {
  const { user, authenticated, loading, clearAuth } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({
    Overview: true,
    'Assessment Management': true,
    'Student Management': true,
    'Placement Activities': true,
    'Student Support': true,
    Insights: true,
    Settings: true,
  });
  const pathname = usePathname();
  const [currentSearch, setCurrentSearch] = React.useState('');
  const router = useRouter();

  React.useEffect(() => {
    const syncSearch = () => setCurrentSearch(window.location.search);
    syncSearch();
    window.addEventListener('popstate', syncSearch);
    return () => window.removeEventListener('popstate', syncSearch);
  }, [pathname]);

  // Route protection
  React.useEffect(() => {
    if (!loading && !authenticated) redirect('/login');
    if (
      !loading &&
      authenticated &&
      user?.role !== UserRole.FACULTY &&
      user?.role !== UserRole.ADMIN
    ) {
      redirect('/');
    }
  }, [loading, authenticated, user]);

  if (loading || !authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-[#FF6B1A]" />
      </div>
    );
  }

  // The interview room is full-screen: no portal chrome. Only faculty may run interviews.
  if (pathname.startsWith('/faculty/interviews/room/')) {
    return user?.role === UserRole.FACULTY ? <>{children}</> : null;
  }

  const name = user?.fullName || 'Faculty';
  const title = pathname.startsWith('/faculty/reviews/')
    ? 'Review Evidence'
    : pathname.startsWith('/faculty/students/')
      ? 'Student Profile'
      : pathname.startsWith('/faculty/interviews/')
        ? 'Interview Details'
        : (PAGE_TITLES.find(
            ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`),
          )?.[1] ?? 'Faculty Portal');
  const closeMenu = () => setIsMobileMenuOpen(false);

  return (
    <FacultyWorkspaceProvider>
      <div className="flex min-h-screen bg-[#F8FAFC]">
        {/* Sidebar */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-[#E5E7EB] bg-white transition-transform duration-300 ease-in-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
            isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-[#E5E7EB] px-5">
            <Link
              href="/faculty/dashboard"
              aria-label="PlaceCampus faculty home"
              onClick={closeMenu}
            >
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
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav
            aria-label="Faculty navigation"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4"
          >
            {navigationGroups.map((group) => {
              const isOpen = expanded[group.name];
              return (
                <section key={group.name}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpanded((current) => ({ ...current, [group.name]: !isOpen }))
                    }
                    className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-slate-400 hover:text-[#0B1F44] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                  >
                    {group.name}
                    <ChevronDown
                      className={cn('h-3.5 w-3.5 transition-transform', isOpen && 'rotate-180')}
                    />
                  </button>
                  {isOpen && (
                    <div className="mt-1 space-y-0.5">
                      {group.items.map((item) => {
                        const [itemPath, itemQuery] = item.href.split('?');
                        const expectedQuery = new URLSearchParams(itemQuery ?? '');
                        const actualQuery = new URLSearchParams(currentSearch);
                        const queryMatches = [...expectedQuery].every(([key, value]) => actualQuery.get(key) === value);
                        const isAssessmentIndex = itemPath === '/faculty/assessments';
                        const active = pathname === itemPath && queryMatches && (Boolean(itemQuery) || !isAssessmentIndex || actualQuery.size === 0);
                        return (
                          <Link
                            key={item.name}
                            href={item.href}
                            onClick={() => { closeMenu(); setCurrentSearch(itemQuery ? `?${itemQuery}` : ''); }}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300',
                              active
                                ? 'bg-[#FF6500] font-semibold text-white shadow-[0_8px_18px_-12px_rgba(255,101,0,0.8)]'
                                : 'text-[#10264A]/80 hover:bg-[#FFF1E8] hover:text-[#10264A]',
                            )}
                          >
                            <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                            {item.name}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </nav>

          <div className="border-t border-[#E5E7EB] p-3">
            <button
              type="button"
              onClick={() => {
                clearAuth();
                router.replace('/login');
              }}
              className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-semibold text-[#B54735] transition hover:bg-[#FFF3F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
            >
              <LogOut className="h-[17px] w-[17px]" aria-hidden="true" />
              Logout
            </button>
          </div>
        </aside>

        {isMobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#0B1F44]/25 lg:hidden"
            onClick={closeMenu}
            aria-hidden="true"
          />
        )}

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-[#E5E7EB] bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open menu"
              className="-ml-1 rounded-lg p-2 text-[#0B1F44] hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            {title ? (
              <p className="min-w-0 flex-1 truncate text-lg font-bold text-[#0B1F44] sm:text-2xl">
                {title}
              </p>
            ) : (
              <span className="min-w-0 flex-1" aria-hidden="true" />
            )}
            <NotificationBell inboxHref="/faculty/notifications" variant="link" />
            <span aria-hidden="true" className="hidden h-8 w-px bg-[#E5E7EB] sm:block" />
            <UserMenu
              name={name}
              roleLabel={user?.designation || 'Faculty'}
              compact
              switchRoleHref={(user?.roles?.length ?? 0) > 1 ? '/select-role' : undefined}
              onLogout={() => clearAuth()}
            />
          </header>

          <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</div>
        </div>
      </div>
    </FacultyWorkspaceProvider>
  );
}

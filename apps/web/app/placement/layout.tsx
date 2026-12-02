'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChartNoAxesCombined,
  Home,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Send,
  Settings,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/features/auth/components/auth-provider';
import { SwitchRoleLink } from '@/features/auth/components/switch-role-link';
import { UserRole } from '@placecampus/shared-types';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { useUnreadNotificationCount } from '@/features/notifications/hooks/use-notifications';
import { usePlacementDrives } from '@/features/drives/hooks/use-drives';
import { usePlacementApplicationsSummary } from '@/features/applications/hooks/use-applications';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, items: [
    { label: 'Dashboard', href: '/placement/dashboard', icon: LayoutDashboard },
  ] },
  { id: 'recruitment', label: 'Recruitment', icon: BriefcaseBusiness, items: [
    { label: 'Placement Drives', href: '/placement/drives', icon: BriefcaseBusiness },
    { label: 'Companies & Recruiters', href: '/placement/companies', icon: Building2 },
    { label: 'Eligible Students', href: '/placement/eligible-students', icon: Users },
    { label: 'Applications', href: '/placement/applications', icon: Send },
    { label: 'Shortlisting', href: '/placement/shortlisting', icon: ListChecks },
  ] },
  { id: 'hiring', label: 'Hiring Management', icon: CalendarClock, items: [
    { label: 'Interview Management', href: '/placement/interviews', icon: CalendarClock },
    { label: 'Assessment Results', href: '/placement/assessment-results', icon: FileCheck2 },
    { label: 'Offers & Selections', href: '/placement/offers', icon: Trophy },
  ] },
  { id: 'insights', label: 'Insights & Communication', icon: BarChart3, items: [
    { label: 'Placement Reports', href: '/placement/reports', icon: ChartNoAxesCombined },
    { label: 'Notifications', href: '/placement/notifications', icon: Bell },
    { label: 'Activity Logs', href: '/placement/activity-logs', icon: ClipboardList },
  ] },
  { id: 'settings', label: 'Settings', icon: Settings, items: [
    { label: 'Settings', href: '/placement/settings', icon: Settings },
  ] },
];

export default function PlacementLayout({ children }: { children: React.ReactNode }) {
  const { user, authenticated, loading, clearAuth } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({ overview: true, recruitment: true, hiring: true, insights: true, settings: true });
  const unread = useUnreadNotificationCount();
  const drivesQuery = usePlacementDrives();
  const applicationsQuery = usePlacementApplicationsSummary((drivesQuery.data ?? []).map((drive) => drive.id));
  const pendingApplications = applicationsQuery.applications.filter((application) => application.status === 'APPLIED' || application.status === 'UNDER_REVIEW').length;
  React.useEffect(() => {
    if (!loading && !authenticated) router.replace('/login');
    else if (!loading && authenticated && user?.role !== UserRole.PLACEMENT_OFFICER) router.replace('/');
  }, [loading, authenticated, user?.role, router]);
  const initials = (user?.fullName || 'Placement Officer')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const sidebarProfileName = user?.fullName === 'Demo Placement Officer'
    ? 'Placement Officer'
    : user?.fullName || 'Placement Officer';
  const sidebarInitials = sidebarProfileName
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const current = navigation.flatMap((group) => group.items).find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const currentGroup = navigation.find((group) => group.items.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)));
  React.useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);
  // Third breadcrumb level for the drive sub-pages.
  const driveCrumb =
    pathname === '/placement/drives/new'
      ? 'Create Drive'
      : /^\/placement\/drives\/[^/]+\/edit$/.test(pathname)
        ? 'Edit Drive'
        : /^\/placement\/drives\/[^/]+$/.test(pathname)
          ? 'Drive Details'
          : null;

  if (loading || !authenticated || user?.role !== UserRole.PLACEMENT_OFFICER)
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa]">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-[#ff5a1f]" />
      </div>
    );

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#172b4d] md:flex">
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/25 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-[#e5e7eb] bg-white transition-[width,transform] duration-300 md:sticky md:top-0 md:h-screen md:translate-x-0',
          collapsed && 'md:w-[84px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
        <div
          className={cn(
            'flex h-[76px] items-center border-b border-[#eef0f2] px-5',
            collapsed && 'md:justify-center md:px-3',
          )}
        >
          <Link
            href="/placement/dashboard"
            aria-label="PlaceCampus dashboard"
            className="flex min-w-0 items-center"
          >
            <Image
              src="/images/placecampus-logo-trimmed.png"
              alt="PlaceCampus"
              width={1200}
              height={269}
              priority
              className={cn('h-9 w-auto object-contain', collapsed && 'md:hidden')}
            />
            <span
              className={cn(
                'hidden text-xl font-extrabold tracking-tight',
                collapsed && 'md:block',
              )}
            >
              P<span className="text-[#ff5a1f]">C</span>
            </span>
          </Link>
          <button
            aria-label="Close navigation"
            className="ml-auto rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
          <button
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
            className="ml-auto hidden rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-[#172b4d] md:block"
          >
            <span className="sr-only">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
            {collapsed ? (
              <ChevronsRight className="h-4 w-4" />
            ) : (
              <ChevronsLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav
          aria-label="Placement navigation"
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4"
        >
          {navigation.map((group) => {
            const GroupIcon = group.icon;
            const expanded = expandedGroups[group.id];
            return (
              <section key={group.id} aria-label={group.label}>
                <button
                  type="button"
                  aria-label={`${expanded ? 'Collapse' : 'Expand'} ${group.label}`}
                  aria-expanded={expanded}
                  title={collapsed ? group.label : undefined}
                  onClick={() => setExpandedGroups((current) => ({ ...current, [group.id]: !current[group.id] }))}
                  className={cn(
                    'flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 transition hover:bg-slate-50 hover:text-[#172b4d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5a1f]/40',
                    collapsed && 'md:justify-center md:px-0',
                  )}
                >
                  <GroupIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className={cn('min-w-0 flex-1 truncate', collapsed && 'md:hidden')}>{group.label}</span>
                  <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', expanded && 'rotate-180', collapsed && 'md:hidden')} aria-hidden="true" />
                </button>
                {expanded && (
                  <div className="mt-1 space-y-0.5">
                    {group.items.map(({ label, href, icon: Icon }) => {
                      const active = pathname === href || pathname.startsWith(`${href}/`);
                      const badgeCount = href === '/placement/notifications' ? unread.data?.count ?? 0 : href === '/placement/applications' ? pendingApplications : 0;
                      return (
                        <Link
                          key={label}
                          href={href}
                          onClick={() => setMobileOpen(false)}
                          title={collapsed ? `${label}${badgeCount > 0 ? ` (${badgeCount})` : ''}` : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'group relative flex min-h-10 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5a1f]/40',
                            active ? 'bg-[#fff2ec] text-[#f15a24]' : 'text-slate-700 hover:bg-slate-50 hover:text-[#172b4d]',
                            collapsed && 'md:justify-center md:px-0',
                          )}
                        >
                          <Icon className={cn('h-[18px] w-[18px] shrink-0 text-slate-400 transition-colors group-hover:text-[#f15a24]', active && 'text-[#f15a24]')} aria-hidden="true" />
                          <span className={cn('min-w-0 flex-1 truncate', collapsed && 'md:hidden')}>{label}</span>
                          {badgeCount > 0 && <span className={cn('ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-[#f15a24] px-1.5 py-0.5 text-[10px] font-bold leading-4 text-white', collapsed && 'md:absolute md:right-2 md:top-1 md:min-w-2 md:h-2 md:p-0 md:text-transparent')} aria-label={`${badgeCount} ${label === 'Notifications' ? 'unread notifications' : 'pending applications'}`}>{collapsed ? <span className="md:hidden">{badgeCount > 99 ? '99+' : badgeCount}</span> : badgeCount > 99 ? '99+' : badgeCount}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </nav>

        <div className="border-t border-[#eef0f2] p-3">
          <div className={cn('mb-2', collapsed && 'md:hidden')}>
            <SwitchRoleLink />
          </div>
          <div
            className={cn(
              'mb-2 flex items-center gap-3 rounded-xl px-3 py-2',
              collapsed && 'md:justify-center md:px-0',
            )}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff0e9] text-sm font-bold text-[#f15a24]">
              {sidebarInitials}
            </div>
            <div className={cn('min-w-0', collapsed && 'md:hidden')}>
              <p className="truncate text-sm font-semibold text-[#172b4d]">
                {sidebarProfileName}
              </p>
              <p className="text-xs text-slate-500">Placement Officer</p>
            </div>
          </div>
          <button
            onClick={() => void clearAuth()}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50',
              collapsed && 'md:justify-center md:px-0',
            )}
            title={collapsed ? 'Log out' : undefined}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            <span className={cn(collapsed && 'md:hidden')}>Log out</span>
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-[#e5e7eb] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
              <Home className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <Link className="text-slate-500 transition-colors hover:text-[#f15a24]" href="/placement/dashboard">
                Workspace
              </Link>
              <ChevronRight className="h-4 w-4 text-slate-400" />
              {driveCrumb ? (
                <>
                  <Link className="text-slate-500 transition-colors hover:text-[#f15a24]" href="/placement/drives">
                    Placement Drives
                  </Link>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                  <span aria-current="page" className="truncate font-medium text-[#172b4d]">{driveCrumb}</span>
                </>
              ) : (
                <>
                  <span className="truncate text-slate-500">{currentGroup?.label ?? 'Placement'}</span>
                  <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span aria-current="page" className="truncate font-semibold text-[#10264A]">{current?.label || 'Placement'}</span>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <NotificationBell inboxHref="/placement/notifications" />
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 rounded-xl p-1.5 pr-2 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5a1f]/30">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fff0e9] text-xs font-bold text-[#f15a24]">
                  {initials}
                </span>
                <span className="hidden max-w-36 truncate text-sm font-medium sm:block">
                  {user?.fullName || 'Placement Officer'}
                </span>
                <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 rounded-xl bg-white p-1.5">
                <div className="px-2.5 py-2">
                  <p className="truncate text-sm font-semibold">
                    {user?.fullName || 'Placement Officer'}
                  </p>
                  <p className="text-xs text-slate-500">Placement Officer</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/placement/notifications">Notifications</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/placement/settings">Account settings</Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void clearAuth()}
                  className="text-rose-600 focus:text-rose-600"
                >
                  <LogOut className="h-4 w-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1440px] animate-in fade-in duration-500">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

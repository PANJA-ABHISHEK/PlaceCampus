"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, apiClient } from "@/lib/api-client";
import { AlertCircle, ArrowDownToLine, Ban, Building2, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, GraduationCap, KeyRound, Loader2, Mail, MoreHorizontal, Phone, RefreshCw, Search, ShieldCheck, UserRound, UsersRound, X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type AdminUser = {
  id: string; fullName: string; email: string; roles: string[]; designation?: string; department?: string;
  employeeId?: string; institutionalId?: string; batch?: string; graduationYear?: number; isActive: boolean;
  accountStatus: string; emailStatus?: string; employmentStatus?: string; isDemoData: boolean;
  lastLoginAt?: string; createdAt: string; accountSource?: string;
};
type UserPage = { items: AdminUser[]; total: number; page: number; limit: number };
type Overview = { total: number; active: number; pendingApprovals: number; suspended: number; departments: string[]; batches: string[]; graduationYears: number[] };
type UserDetails = AdminUser & { status: string; phone?: string; program?: string; companyName?: string; identityStatus?: string; accountSource?: string; activity: Array<{ action: string; actorRole: string; success: boolean; reason?: string; createdAt: string }> };
type Filters = { search: string; role: string; status: string; department: string; batch: string; graduationYear: string; lastLogin: string; source: string };
const initialFilters: Filters = { search: "", role: "", status: "", department: "", batch: "", graduationYear: "", lastLogin: "", source: "" };
// Role values match the lowercase UserRole enum persisted by the API.
const roles = ["student", "faculty", "placement_officer", "placement_head", "admin", "recruiter"];
const statuses = ["ACTIVE", "PENDING_APPROVAL", "INVITED", "SUSPENDED", "DEACTIVATED"];
const control = "h-10 rounded-xl border border-[#E1E6ED] bg-white px-3 text-[13px] text-[#142D4E] outline-none transition focus:border-[#F47721]/60 focus:ring-2 focus:ring-[#F47721]/10";
const filterControl = cn(control, "w-full appearance-none pr-8 sm:w-auto");
const humanize = (value?: string) => (value ?? "").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const formatDate = (value?: string) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Never";
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "U";

export default function AdminUsersPage() {
  const [filters, setFilters] = React.useState<Filters>(initialFilters);
  const [page, setPage] = React.useState(1);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<"overview" | "activity" | "actions">("overview");
  const [menuUser, setMenuUser] = React.useState<string | null>(null);
  const [confirmUser, setConfirmUser] = React.useState<AdminUser | null>(null);
  const qc = useQueryClient();
  const overview = useQuery({ queryKey: ["admin", "users", "overview"], queryFn: () => apiClient.get<Overview>("/admin/users/overview") });
  const users = useQuery({
    queryKey: ["admin", "users", filters, page],
    queryFn: () => apiClient.get<UserPage>("/admin/users", { params: { ...filters, page: String(page), limit: "20" } }),
    placeholderData: (previous) => previous,
  });
  const details = useQuery({ queryKey: ["admin", "users", detailId], queryFn: () => apiClient.get<UserDetails>(`/admin/users/${detailId}`), enabled: !!detailId });
  const updateStatus = useMutation({
    mutationFn: (value: { id: string; status: "ACTIVE" | "SUSPENDED" }) => apiClient.patch(`/admin/users/${value.id}/status`, { status: value.status }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "users"] }); toast.success("Account status updated"); setConfirmUser(null); setMenuUser(null); },
    onError: (error) => toast.error("Couldn’t update account status", { description: error instanceof ApiError ? error.message : "Please try again." }),
  });
  const sendPasswordReset = useMutation({
    mutationFn: (email: string) => apiClient.post("/auth/forgot-password", { email }),
    onSuccess: () => { toast.success("Password reset instructions sent", { description: "If the account is active and verified, a secure reset link has been emailed." }); setMenuUser(null); },
    onError: (error) => toast.error("Couldn’t send password reset", { description: error instanceof ApiError ? error.message : "Please try again." }),
  });
  const data = users.data;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const hasFilters = Object.values(filters).some(Boolean);
  const patchFilter = (key: keyof Filters, value: string) => { setFilters((old) => ({ ...old, [key]: value })); setPage(1); setSelected([]); };
  const clearFilters = () => { setFilters(initialFilters); setPage(1); setSelected([]); };
  const setStatusFilter = (value: string) => { patchFilter("status", value); document.getElementById("user-directory")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const openDetails = (id: string) => { setDetailId(id); setActiveTab("overview"); setMenuUser(null); };
  const changeStatus = async (user: AdminUser) => setConfirmUser(user);
  const bulkStatus = async (status: "ACTIVE" | "SUSPENDED") => {
    const chosen = data?.items.filter((item) => selected.includes(item.id)) ?? [];
    if (!chosen.length) return;
    try {
      const eligible = chosen.filter((user) => user.isActive || user.accountStatus === "SUSPENDED");
      let succeeded = 0;
      let failed = 0;
      for (const user of eligible) {
        try { await apiClient.patch(`/admin/users/${user.id}/status`, { status }); succeeded += 1; }
        catch { failed += 1; }
      }
      if (failed) toast.warning(`${succeeded} accounts updated`, { description: `${failed} could not be updated. Review their account workflows or permissions.` });
      else toast.success(`${eligible.length} account${eligible.length === 1 ? "" : "s"} updated`);
      setSelected([]); void qc.invalidateQueries({ queryKey: ["admin", "users"] });
    } catch { toast.error("Bulk update failed"); }
  };
  const exportUsers = async (onlySelected = false) => {
    try {
      const rows = await apiClient.get<Array<Record<string, string>>>("/admin/users/export", { params: { ...filters, ...(onlySelected && selected.length ? { ids: selected.join(",") } : {}) } });
      if (!rows.length) { toast.info("There are no users to export"); return; }
      const columns = ["name", "email", "institutionalId", "roles", "department", "status", "lastLoginAt", "source"];
      const csv = [columns.join(","), ...rows.map((row) => columns.map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(","))].join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url; link.download = "placecampus-users.csv"; link.click(); URL.revokeObjectURL(url);
      toast.success(`${rows.length.toLocaleString()} users exported`);
    } catch { toast.error("Couldn’t export users"); }
  };
  const allVisibleSelected = !!data?.items.length && data.items.every((user) => selected.includes(user.id));

  return <div className="relative mx-auto w-full max-w-[1600px] space-y-5 pb-8 text-[#142D4E]">
    <header className="relative isolate flex min-h-[178px] flex-col justify-between gap-5 overflow-hidden rounded-[26px] border border-[#F3DCCB] bg-[linear-gradient(112deg,#FFFFFF_0%,#FFFAF6_52%,#FFF0E5_100%)] px-5 py-6 shadow-[0_8px_28px_-18px_rgba(23,35,61,0.28)] sm:flex-row sm:items-center sm:px-7 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-44 -z-10 h-[350px] w-[720px] rotate-[-18deg] rounded-[50%] border-[32px] border-[#F47721]/[0.045]" />
      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#8190A6]"><span>Admin</span><ChevronRight className="h-3 w-3 text-[#F47721]" /><span className="text-[#F47721]">User Management</span></nav>
        <h1 className="mt-3 text-[26px] font-extrabold tracking-tight text-[#142D4E] sm:text-[32px]">User Management</h1>
        <p className="mt-1 text-sm font-medium text-[#526A87] sm:text-[15px]">Manage institutional users, account access, roles and permissions.</p>
        <p className="mt-2 max-w-2xl text-xs leading-5 text-[#7C8999]">Review account status and institutional profiles in one place. New student and faculty accounts continue to be provisioned through Bulk Imports.</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-center">
        <button type="button" onClick={() => void exportUsers()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#142D4E] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D3E68]"><ArrowDownToLine className="h-4 w-4" />Export Users</button>
      </div>
    </header>

    <section aria-label="User account summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryCard icon={UsersRound} title="Total Users" value={overview.data?.total} note="All institutional accounts" tone="blue" loading={overview.isLoading} onClick={() => { clearFilters(); document.getElementById("user-directory")?.scrollIntoView({ behavior: "smooth" }); }} active={!filters.status} />
      <SummaryCard icon={GraduationCap} title="Active Accounts" value={overview.data?.active} note="Accounts with sign-in access" tone="green" loading={overview.isLoading} onClick={() => setStatusFilter("ACTIVE")} active={filters.status === "ACTIVE"} />
      <SummaryCard icon={Clock3} title="Pending Approvals" value={overview.data?.pendingApprovals} note="Awaiting institutional review" tone="amber" loading={overview.isLoading} onClick={() => setStatusFilter("PENDING_APPROVAL")} active={filters.status === "PENDING_APPROVAL"} />
      <SummaryCard icon={Ban} title="Suspended Accounts" value={overview.data?.suspended} note="Sign-in access is paused" tone="red" loading={overview.isLoading} onClick={() => setStatusFilter("SUSPENDED")} active={filters.status === "SUSPENDED"} />
    </section>

    <section className="rounded-[22px] border border-[#E5EAF0] bg-white p-4 shadow-[0_8px_30px_-26px_rgba(20,43,77,0.25)] sm:p-5" aria-label="User filters">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        <label className="relative min-w-0 flex-1 xl:max-w-[330px]"><span className="sr-only">Search users</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71839A]" /><input className={cn(control, "w-full rounded-full pl-9")} value={filters.search} onChange={(e) => patchFilter("search", e.target.value)} placeholder="Search name, email, roll or employee ID" /></label>
        <div className="flex min-w-0 flex-1 flex-wrap gap-2">
          <FilterSelect label="Role" value={filters.role} onChange={(value) => patchFilter("role", value)} all="Role" options={roles} />
          <FilterSelect label="Department" value={filters.department} onChange={(value) => patchFilter("department", value)} all="Department" options={overview.data?.departments ?? []} />
          <FilterSelect label="Account status" value={filters.status} onChange={(value) => patchFilter("status", value)} all="Status" options={statuses} />
          <FilterSelect label="Batch" value={filters.batch} onChange={(value) => patchFilter("batch", value)} all="Batch" options={overview.data?.batches ?? []} />
          <FilterSelect label="Graduation year" value={filters.graduationYear} onChange={(value) => patchFilter("graduationYear", value)} all="Year" options={(overview.data?.graduationYears ?? []).map(String)} />
          <FilterSelect label="Last login" value={filters.lastLogin} onChange={(value) => patchFilter("lastLogin", value)} all="Last login" options={["30_DAYS", "90_DAYS", "NEVER"]} />
          <FilterSelect label="Account source" value={filters.source} onChange={(value) => patchFilter("source", value)} all="Source" options={["BULK_IMPORT", "REGISTRATION", "OTHER"]} />
        </div>
        {hasFilters && <button type="button" onClick={clearFilters} className="h-10 shrink-0 rounded-full px-3 text-sm font-semibold text-[#B95017] transition hover:bg-[#FFF4EC]">Clear all</button>}
      </div>
    </section>

    <section id="user-directory" className="scroll-mt-4 overflow-hidden rounded-[22px] border border-[#E5EAF0] bg-white shadow-[0_8px_30px_-26px_rgba(20,43,77,0.25)]">
      {selected.length > 0 && <div className="flex flex-wrap items-center gap-2 border-b border-[#E8EDF3] bg-[#FFFAF6] px-4 py-3 sm:px-5"><span className="mr-auto text-sm font-semibold text-[#314A68]">{selected.length} selected</span><button type="button" onClick={() => void bulkStatus("SUSPENDED")} disabled={updateStatus.isPending} className="h-9 rounded-lg border border-[#F4C8BE] bg-white px-3 text-xs font-semibold text-[#A43E36] hover:bg-red-50">Suspend</button><button type="button" onClick={() => void bulkStatus("ACTIVE")} disabled={updateStatus.isPending} className="h-9 rounded-lg border border-[#BCE4D0] bg-white px-3 text-xs font-semibold text-[#197A4D] hover:bg-emerald-50">Activate</button><button type="button" onClick={() => void exportUsers(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DCE3EC] bg-white px-3 text-xs font-semibold text-[#425875] hover:bg-slate-50"><ArrowDownToLine className="h-3.5 w-3.5" />Export selected</button><button type="button" onClick={() => setSelected([])} className="p-2 text-[#687A90] hover:text-[#142D4E]" aria-label="Clear selection"><X className="h-4 w-4" /></button></div>}
      <div className="flex items-center justify-between gap-3 border-b border-[#E8EDF3] px-4 py-4 sm:px-5"><div><h2 className="text-base font-bold text-[#142D4E]">Institutional directory</h2><p className="mt-0.5 text-xs text-[#7B8797]">{data ? `${data.total.toLocaleString()} accounts match your filters` : "Current user accounts"}</p></div>{users.isFetching && !users.isLoading && <RefreshCw className="h-4 w-4 animate-spin text-[#F47721]" aria-label="Refreshing users" />}</div>
      {users.isLoading ? <div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-14 rounded-xl" />)}</div>
        : users.isError ? <ErrorState onRetry={() => users.refetch()} />
          : !data?.items.length ? <div className="flex flex-col items-center px-6 py-14 text-center"><UserRound className="mb-3 h-8 w-8 text-[#8D9AAD]" /><p className="font-semibold text-[#142D4E]">No matching accounts</p><p className="mt-1 text-sm text-[#7B8797]">Adjust or clear your filters to view users.</p></div>
            : <div className="overflow-x-auto"><table className="w-full min-w-[1120px] text-left text-[13px]">
              <thead className="sticky top-0 z-10 bg-[#F7F9FC] text-[11px] font-bold uppercase tracking-[0.055em] text-[#66758A]"><tr><th className="w-11 px-4 py-3"><input aria-label="Select all visible users" type="checkbox" checked={allVisibleSelected} onChange={(event) => { const visible = data?.items.map((user) => user.id) ?? []; setSelected(event.target.checked ? [...new Set([...selected, ...visible])] : selected.filter((id) => !visible.includes(id))); }} className="h-4 w-4 accent-[#F47721]" /></th><th className="px-3 py-3">User</th><th className="px-3 py-3">Institutional ID</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Department</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Last login</th><th className="px-3 py-3">Source</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-[#EDF0F4]">{data.items.map((user) => <tr key={user.id} className="group transition hover:bg-[#FCFCFD]">
                <td className="px-4 py-3"><input aria-label={`Select ${user.fullName}`} type="checkbox" checked={selected.includes(user.id)} onChange={(event) => setSelected((old) => event.target.checked ? [...old, user.id] : old.filter((id) => id !== user.id))} className="h-4 w-4 accent-[#F47721]" /></td>
                <td className="px-3 py-3"><button type="button" onClick={() => openDetails(user.id)} className="flex min-w-[220px] items-center gap-3 text-left"><Avatar name={user.fullName} /><span className="min-w-0"><span className="block truncate font-bold text-[#1C3556] group-hover:text-[#C8581B]">{user.fullName}{user.isDemoData && <span className="ml-2 rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">Demo</span>}</span><span className="mt-0.5 block truncate text-xs text-[#748299]">{user.email}</span></span></button></td>
                <td className="px-3 py-3 font-medium text-[#3F5572]">{user.institutionalId || "—"}</td>
                <td className="px-3 py-3"><div className="flex flex-wrap gap-1">{user.roles.map((role) => <RoleBadge key={role} role={role} />)}</div></td>
                <td className="px-3 py-3 text-[#52677F]">{user.department || "—"}</td>
                <td className="px-3 py-3"><StatusBadge status={user.accountStatus} /></td>
                <td className="whitespace-nowrap px-3 py-3 text-xs text-[#586C85]">{user.lastLoginAt ? formatDate(user.lastLoginAt) : "Never"}</td>
                <td className="px-3 py-3"><SourceBadge source={user.accountSource} /></td>
                <td className="relative px-4 py-3 text-right"><button type="button" aria-label={`Actions for ${user.fullName}`} aria-expanded={menuUser === user.id} onClick={() => setMenuUser((current) => current === user.id ? null : user.id)} className="inline-flex h-9 w-10 items-center justify-center rounded-xl border border-[#E7EBF1] text-[#52677F] shadow-sm transition hover:border-[#F4D5C3] hover:text-[#C8581B]"><MoreHorizontal className="h-5 w-5" /></button>{menuUser === user.id && <div className="absolute right-5 top-12 z-20 w-52 rounded-xl border border-[#E5EAF0] bg-white p-1.5 text-left shadow-xl"><MenuItem onClick={() => openDetails(user.id)} icon={UserRound}>View details</MenuItem>{(user.isActive || user.accountStatus === "SUSPENDED") && <MenuItem onClick={() => void changeStatus(user)} icon={user.isActive ? Ban : Check} danger={user.isActive}>{user.isActive ? "Suspend account" : "Activate account"}</MenuItem>}{user.emailStatus === "VERIFIED" && user.isActive && <MenuItem onClick={() => sendPasswordReset.mutate(user.email)} icon={KeyRound}>Send password reset</MenuItem>}<p className="px-2.5 py-2 text-[10px] leading-4 text-[#8995A5]">Invitations remain managed by existing provisioning workflows.</p></div>}</td>
              </tr>)}</tbody>
            </table></div>}
      {data && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EDF3] px-4 py-3.5 text-sm sm:px-5"><span className="text-xs text-[#748299]">Showing {data.total ? (page - 1) * data.limit + 1 : 0}–{Math.min(page * data.limit, data.total)} of {data.total.toLocaleString()}</span><div className="flex items-center gap-2"><label className="sr-only" htmlFor="page-size">Rows per page</label><select id="page-size" value={data.limit} onChange={() => { setPage(1); }} className="h-9 rounded-lg border border-[#E1E6ED] bg-white px-2 text-xs text-[#415672]"><option value="20">20 / page</option></select><button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCE3EC] disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button><span className="min-w-[82px] text-center text-xs font-medium text-[#52677F]">Page {page} of {pageCount}</span><button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCE3EC] disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button></div></div>}
    </section>

    {detailId && <><button type="button" aria-label="Close user details" onClick={() => setDetailId(null)} className="fixed inset-0 z-40 bg-[#12253B]/25 backdrop-blur-[1px]" /><aside aria-label="User details" className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-[#E5EAF0] bg-[#FCFDFE] shadow-2xl"><div className="flex items-center justify-between border-b border-[#E8EDF3] bg-white px-5 py-4"><div><p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#8A97A8]">Institutional directory</p><h2 className="mt-1 text-lg font-bold text-[#142D4E]">User details</h2></div><button type="button" onClick={() => setDetailId(null)} aria-label="Close drawer" className="rounded-lg p-2 text-[#66758A] hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
      {details.isLoading ? <div className="space-y-4 p-5"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-12 rounded-xl" /><Skeleton className="h-60 rounded-2xl" /></div> : details.isError || !details.data ? <ErrorState onRetry={() => details.refetch()} /> : <><div className="flex items-center gap-3 bg-white px-5 py-5"><Avatar name={details.data.fullName} large /><div className="min-w-0 flex-1"><h3 className="truncate text-base font-extrabold text-[#142D4E]">{details.data.fullName}</h3><p className="mt-0.5 truncate text-xs text-[#718198]">{details.data.email}</p><div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge status={details.data.status} />{details.data.roles.map((role) => <RoleBadge key={role} role={role} />)}</div></div></div>
        <div role="tablist" aria-label="User detail sections" className="grid grid-cols-3 border-y border-[#E8EDF3] bg-white px-4">{(["overview", "activity", "actions"] as const).map((tab) => <button key={tab} role="tab" aria-selected={activeTab === tab} type="button" onClick={() => setActiveTab(tab)} className={cn("relative py-3 text-sm font-semibold capitalize", activeTab === tab ? "text-[#D65A18] after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[#F47721]" : "text-[#77859A] hover:text-[#142D4E]")}>{tab}</button>)}</div>
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === "overview" && <div className="space-y-3"><DetailSection title="Personal information"><DetailLine icon={Mail} label="Email" value={details.data.email} /><DetailLine icon={Phone} label="Phone" value={details.data.phone} /><DetailLine icon={UserRound} label="Institutional ID" value={details.data.institutionalId} /></DetailSection><DetailSection title="Institutional information"><DetailLine icon={ShieldCheck} label="Role" value={details.data.roles.map(humanize).join(", ")} /><DetailLine icon={Building2} label="Department" value={details.data.department} /><DetailLine icon={GraduationCap} label="Program" value={details.data.program} /><DetailLine icon={UsersRound} label="Batch" value={details.data.batch} /><DetailLine icon={CalendarDays} label="Graduation year" value={details.data.graduationYear?.toString()} /><DetailLine icon={Building2} label={details.data.roles.some((role) => role.toLowerCase() === "recruiter") ? "Company" : "Designation"} value={details.data.companyName ?? details.data.designation} /></DetailSection><DetailSection title="Account information"><DetailLine icon={CalendarDays} label="Created" value={formatDate(details.data.createdAt)} /><DetailLine icon={ArrowDownToLine} label="Source" value={humanize(details.data.accountSource)} /><DetailLine icon={Clock3} label="Last login" value={formatDate(details.data.lastLoginAt)} /><DetailLine icon={Mail} label="Email verification" value={humanize(details.data.emailStatus)} /><DetailLine icon={ShieldCheck} label="Identity verification" value={humanize(details.data.identityStatus)} /></DetailSection></div>}
          {activeTab === "activity" && <DetailSection title="Recent account activity">{details.data.activity.length ? details.data.activity.map((entry, index) => <div key={`${entry.action}-${entry.createdAt}-${index}`} className="flex gap-3 border-b border-[#EDF0F4] py-3 last:border-0"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#F47721]" /><div className="min-w-0"><p className="text-sm font-semibold text-[#304967]">{humanize(entry.action)}</p><p className="mt-1 text-xs text-[#7C8999]">{entry.actorRole ? `By ${humanize(entry.actorRole)} · ` : ""}{formatDate(entry.createdAt)}{entry.reason ? ` · ${entry.reason}` : ""}</p></div></div>) : <p className="py-6 text-center text-sm text-[#7C8999]">No account activity has been recorded.</p>}</DetailSection>}
          {activeTab === "actions" && <DetailSection title="Available account actions">{(details.data.isActive || details.data.status === "SUSPENDED") ? <div><p className="text-xs leading-5 text-[#77859A]">Status changes are recorded in the administrative activity log.</p><button type="button" onClick={() => { setDetailId(null); setConfirmUser(details.data as AdminUser); }} className={cn("mt-4 h-10 w-full rounded-xl font-semibold", details.data.isActive ? "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100" : "bg-emerald-600 text-white hover:bg-emerald-700")}>{details.data.isActive ? "Suspend account" : "Activate account"}</button>{details.data.isActive && details.data.emailStatus === "VERIFIED" && <button type="button" disabled={sendPasswordReset.isPending} onClick={() => sendPasswordReset.mutate(details.data!.email)} className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#DCE3EC] bg-white text-sm font-semibold text-[#425875] hover:bg-slate-50 disabled:opacity-50">{sendPasswordReset.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}Send password reset link</button>}</div> : <p className="text-sm leading-6 text-[#77859A]">This account is {humanize(details.data.status).toLowerCase()}. Use Bulk Imports or the recruiter approval workflow to manage its lifecycle.</p>}</DetailSection>}
        </div></>}</aside></>}

    {confirmUser && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#12253B]/35 p-4"><div role="dialog" aria-modal="true" aria-labelledby="status-dialog-title" className="w-full max-w-md rounded-2xl border border-[#E5EAF0] bg-white p-5 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><h2 id="status-dialog-title" className="text-lg font-bold text-[#142D4E]">{confirmUser.isActive ? "Suspend account?" : "Activate account?"}</h2><p className="mt-2 text-sm text-[#687A90]">{confirmUser.fullName} · {confirmUser.email}</p><p className="mt-2 text-sm leading-5 text-[#687A90]">{confirmUser.isActive ? "This account will no longer be able to sign in until it is activated again." : "This restores sign-in access for the account."}</p></div><button type="button" onClick={() => setConfirmUser(null)} aria-label="Close confirmation" className="rounded-lg p-1 text-[#748299] hover:bg-slate-100"><X className="h-5 w-5" /></button></div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirmUser(null)} className="h-10 rounded-xl border border-[#DCE3EC] px-4 text-sm font-semibold text-[#425875]">Cancel</button><button type="button" disabled={updateStatus.isPending} onClick={() => updateStatus.mutate({ id: confirmUser.id, status: confirmUser.isActive ? "SUSPENDED" : "ACTIVE" })} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F47721] px-4 text-sm font-semibold text-white disabled:opacity-50">{updateStatus.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Confirm</button></div></div></div>}
  </div>;
}

function SummaryCard({ icon: Icon, title, value, note, tone, loading, active, onClick }: { icon: React.ElementType; title: string; value?: number; note: string; tone: "blue" | "green" | "amber" | "red"; loading: boolean; active: boolean; onClick: () => void }) {
  const palette = { blue: "bg-[#EEF4FF] text-[#3663A6]", green: "bg-[#EAF8F0] text-[#189153]", amber: "bg-[#FFF3E6] text-[#E36A16]", red: "bg-[#FFF0F0] text-[#D94747]" }[tone];
  return <button type="button" onClick={onClick} aria-pressed={active} className={cn("group flex min-h-[112px] items-center gap-3 rounded-[20px] border bg-white px-4 py-4 text-left shadow-[0_6px_25px_-22px_rgba(20,43,77,0.28)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-22px_rgba(20,43,77,0.3)] sm:px-5", active ? "border-[#F3C4A5] ring-2 ring-[#F47721]/10" : "border-[#E5EAF0]")}><span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", palette)}><Icon className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold text-[#68788D]">{title}</span>{loading ? <Skeleton className="mt-1.5 h-7 w-20" /> : <span className="mt-0.5 block text-[25px] font-extrabold leading-7 tabular-nums text-[#142D4E]">{value?.toLocaleString() ?? "—"}</span>}<span className="mt-1 block truncate text-[11px] text-[#8A96A5]">{note}</span></span></button>;
}
function Avatar({ name, large = false }: { name: string; large?: boolean }) { return <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-[linear-gradient(145deg,#EAF1FF,#D9E8FF)] font-bold text-[#315B9A] ring-1 ring-[#DCE8FB]", large ? "h-14 w-14 text-lg" : "h-10 w-10 text-sm")}>{initials(name)}</span>; }
function FilterSelect({ label, all, value, onChange, options }: { label: string; all: string; value: string; onChange: (value: string) => void; options: string[] }) { return <label className="relative"><span className="sr-only">{label}</span><select value={value} onChange={(event) => onChange(event.target.value)} className={filterControl}><option value="">{all}</option>{options.map((option) => <option key={option} value={option}>{humanize(option)}</option>)}</select><ChevronDown className="pointer-events-none absolute right-2.5 top-3 h-3.5 w-3.5 text-[#8090A5]" /></label>; }
function RoleBadge({ role }: { role: string }) { const normalized = role.toUpperCase(); return <span className={cn("rounded-full px-2 py-1 text-[10px] font-bold", normalized === "STUDENT" ? "bg-[#EDF5FF] text-[#3869AC]" : normalized === "RECRUITER" ? "bg-[#F4EEFF] text-[#7450A8]" : normalized === "ADMIN" ? "bg-[#FFF2E8] text-[#BC5B20]" : "bg-[#EFF4F8] text-[#536A84]")}>{humanize(role)}</span>; }
function StatusBadge({ status }: { status: string }) { const tone = status === "ACTIVE" || status === "APPROVED" ? "bg-[#EAF8F0] text-[#16834D]" : status === "SUSPENDED" || status === "REJECTED" ? "bg-[#FFF0F0] text-[#C34242]" : status === "PENDING_APPROVAL" || status === "INVITED" ? "bg-[#FFF4E8] text-[#B8611D]" : "bg-[#F0F2F5] text-[#637186]"; return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold", tone)}><span className="h-1.5 w-1.5 rounded-full bg-current" />{humanize(status)}</span>; }
function SourceBadge({ source }: { source?: string }) { const tone = source === "BULK_IMPORT" ? "bg-[#F4EEFF] text-[#7048A6]" : source === "REGISTRATION" ? "bg-[#FFF2E5] text-[#B95C1C]" : "bg-[#F1F4F7] text-[#66768A]"; return <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-bold", tone)}>{humanize(source || "Institutional")}</span>; }
function DetailSection({ title, children }: { title: string; children: React.ReactNode }) { return <section className="rounded-2xl border border-[#E7EBF1] bg-white p-4 shadow-[0_5px_20px_-18px_rgba(20,43,77,0.32)]"><h3 className="mb-2 text-sm font-bold text-[#142D4E]">{title}</h3>{children}</section>; }
function DetailLine({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value?: string }) { return <div className="flex min-h-9 items-center gap-2.5 border-b border-[#F0F2F5] py-1.5 last:border-0"><Icon className="h-4 w-4 shrink-0 text-[#7589A2]" /><span className="w-[118px] shrink-0 text-xs text-[#7B8797]">{label}</span><span className="min-w-0 break-words text-right text-xs font-medium text-[#304967]">{value || "—"}</span></div>; }
function MenuItem({ icon: Icon, children, onClick, danger = false }: { icon: React.ElementType; children: React.ReactNode; onClick: () => void; danger?: boolean }) { return <button type="button" onClick={onClick} className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition hover:bg-slate-50", danger ? "text-[#B2413B]" : "text-[#425875]")}><Icon className="h-3.5 w-3.5" />{children}</button>; }
function ErrorState({ onRetry }: { onRetry: () => void }) { return <div className="flex flex-col items-center gap-3 px-6 py-12 text-center"><AlertCircle className="h-8 w-8 text-red-500" /><p className="font-semibold text-[#142D4E]">Couldn’t load users</p><p className="text-sm text-[#7B8797]">Check the connection and try again.</p><button type="button" onClick={onRetry} className="rounded-lg border border-[#DCE3EC] px-3 py-2 text-sm font-semibold">Try again</button></div>; }

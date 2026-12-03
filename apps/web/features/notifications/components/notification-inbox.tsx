"use client";

import * as React from "react";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { Bell, Check, CheckCheck, ExternalLink, Loader2, MailOpen, Search, Trash2 } from "lucide-react";
import type { NotificationItem } from "@placecampus/shared-types";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotificationFeed, useDeleteNotification, useNotifications, useUnreadNotificationCount } from "../hooks/use-notifications";

type StatusFilter = "ALL" | "UNREAD" | "READ";

/** Shared inbox used by every existing role route; only the recipient's data differs. */
export function NotificationInbox() {
  const router = useRouter();
  const [status, setStatus] = React.useState<StatusFilter>("ALL");
  const feed = useNotificationFeed(status === "UNREAD" ? { unread: true } : status === "READ" ? { read: true } : {});
  const totalsQuery = useNotifications({ limit: 1 });
  const unreadQuery = useUnreadNotificationCount();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const remove = useDeleteNotification();
  const [search, setSearch] = React.useState("");
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const items = React.useMemo(() => feed.data?.pages.flatMap((page) => page.items) ?? [], [feed.data]);
  const total = totalsQuery.data?.total ?? feed.data?.pages[0]?.total ?? 0;
  const unread = unreadQuery.data?.count ?? items.filter((item) => !item.readAt).length;
  const read = Math.max(total - unread, 0);
  const visible = items.filter((item) => {
    if (status === "UNREAD" && item.readAt) return false;
    if (status === "READ" && !item.readAt) return false;
    const query = search.trim().toLocaleLowerCase();
    return !query || `${item.title} ${item.message}`.toLocaleLowerCase().includes(query);
  });

  const open = (item: NotificationItem) => {
    if (!item.readAt) markRead.mutate(item.id);
    if (item.actionUrl?.startsWith("/")) router.push(item.actionUrl);
  };

  if (feed.isLoading) return <main className="mx-auto w-full max-w-5xl space-y-6" aria-busy="true">
    <InboxHeader unread={0} onMarkAll={() => undefined} markAllDisabled />
    <Skeleton className="h-14 rounded-2xl" />
    <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
  </main>;

  if (feed.isError) return <main className="mx-auto w-full max-w-5xl space-y-6">
    <InboxHeader unread={unread} onMarkAll={() => undefined} markAllDisabled />
    <section role="alert" className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
      <p className="font-semibold text-[#17233D]">Notifications couldn&apos;t load</p>
      <p className="mt-1 text-sm text-slate-500">Check your connection and try again.</p>
      <button type="button" onClick={() => void feed.refetch()} className="mt-4 rounded-xl bg-[#F36F21] px-4 py-2 text-sm font-semibold text-white">Try again</button>
    </section>
  </main>;

  return <main className="mx-auto w-full max-w-5xl space-y-6">
    <InboxHeader unread={unread} onMarkAll={() => markAll.mutate()} markAllDisabled={!unread || markAll.isPending} />
    <section className="overflow-hidden rounded-2xl border border-[#E3E8EF] bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-[#E8ECF1] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div role="tablist" aria-label="Filter notifications" className="inline-flex rounded-xl bg-[#F3F5F8] p-1">
          {([ ["ALL", "All", total], ["UNREAD", "Unread", unread], ["READ", "Read", read] ] as const).map(([key, label, count]) => <button key={key} type="button" role="tab" aria-selected={status === key} onClick={() => setStatus(key)} className={cn("inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition", status === key ? "bg-white text-[#17233D] shadow-sm" : "text-[#64748B] hover:text-[#17233D]")}>
            {label}<span className={cn("rounded-full px-1.5 py-0.5 text-[11px] tabular-nums", status === key ? "bg-[#FFF0E8] text-[#D85D18]" : "bg-white text-slate-500")}>{count}</span>
          </button>)}
        </div>
        <label className="relative block w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <span className="sr-only">Search notifications</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search notifications" className="h-10 w-full rounded-xl border border-[#DCE2E9] bg-white pl-9 pr-3 text-sm text-[#17233D] outline-none transition placeholder:text-slate-400 focus:border-[#F36F21] focus:ring-4 focus:ring-[#F36F21]/10" />
        </label>
      </div>

      {visible.length ? <div className="divide-y divide-[#E8ECF1]">
        {visible.map((item) => <article key={item.id} className={cn("flex flex-col gap-4 p-4 transition-colors sm:flex-row sm:items-start sm:px-5", item.readAt ? "bg-white hover:bg-[#FAFBFC]" : "border-l-[3px] border-l-[#F36F21] bg-[#FFF9F5]")}>
          <button type="button" onClick={() => open(item)} className="flex min-w-0 flex-1 gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36F21]/40">
            <span className={cn("mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", item.readAt ? "bg-[#F3F5F8] text-[#64748B]" : "bg-[#FFF0E8] text-[#F36F21]")}><Bell className="h-5 w-5" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2"><span className="font-semibold text-[#17233D]">{item.title}</span>{!item.readAt && <span className="rounded-full bg-[#FFE8DA] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#B64D12]">New</span>}</span>
              <span className="mt-1 block text-sm leading-relaxed text-[#5F6D80]">{item.message}</span>
              <time className="mt-2 block text-xs text-[#7B8797]" dateTime={item.createdAt}>{format(new Date(item.createdAt), "MMM d, yyyy 'at' h:mm a")}</time>
            </span>
          </button>
          <div className="flex shrink-0 items-center justify-end gap-1 sm:pt-0.5">
            {!item.readAt && <button type="button" aria-label={`Mark ${item.title} as read`} disabled={pendingId === item.id || markRead.isPending} onClick={() => { setPendingId(item.id); markRead.mutate(item.id, { onSettled: () => setPendingId(null) }); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#D85D18] hover:bg-[#FFF0E8] disabled:opacity-50"><Check className="h-4 w-4" />Mark read</button>}
            <button type="button" aria-label={`Dismiss ${item.title}`} disabled={remove.isPending} onClick={() => remove.mutate(item.id)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
            <button type="button" onClick={() => open(item)} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#17233D] hover:bg-[#F3F5F8]">Open<ExternalLink className="h-3.5 w-3.5" /></button>
          </div>
        </article>)}
      </div> : <div className="px-5 py-14 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF0E8] text-[#F36F21]"><MailOpen className="h-6 w-6" /></span>
        <p className="mt-4 font-semibold text-[#17233D]">{items.length ? "No notifications match these filters" : "You’re all caught up"}</p>
        <p className="mt-1 text-sm text-[#64748B]">{items.length ? "Try another status or search term." : "New updates will appear here."}</p>
      </div>}

      {feed.hasNextPage && <div className="border-t border-[#E8ECF1] p-4 text-center"><button type="button" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#DCE2E9] bg-white px-4 text-sm font-semibold text-[#17233D] hover:bg-[#F8FAFC] disabled:opacity-60">{feed.isFetchingNextPage && <Loader2 className="h-4 w-4 animate-spin" />}Load older notifications</button></div>}
    </section>
  </main>;
}

function InboxHeader({ unread, onMarkAll, markAllDisabled }: { unread: number; onMarkAll: () => void; markAllDisabled: boolean }) {
  return <header className="flex flex-col gap-4 rounded-2xl border border-[#E3E8EF] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
    <div className="flex items-start gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E8] text-[#F36F21]"><Bell className="h-5 w-5" aria-hidden="true" /></span>
      <div><h1 className="text-2xl font-bold tracking-tight text-[#17233D] sm:text-3xl">Notifications</h1><p className="mt-1 text-sm text-[#64748B]">Updates and activity from your PlaceCampus workspace.</p><p className="mt-2 text-sm font-semibold text-[#D85D18]">{unread} unread {unread === 1 ? "notification" : "notifications"}</p></div>
    </div>
    <button type="button" onClick={onMarkAll} disabled={markAllDisabled} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#F36F21] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#E66115] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36F21]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"><CheckCheck className="h-4 w-4" />Mark all as read</button>
  </header>;
}

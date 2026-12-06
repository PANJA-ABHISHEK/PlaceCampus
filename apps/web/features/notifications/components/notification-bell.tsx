"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Bell, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { apiClient } from "@/lib/api-client";
import { useMarkNotificationRead, useNotifications, useUnreadNotificationCount } from "../hooks/use-notifications";

/** Shared navbar bell for every authenticated dashboard. */
export function NotificationBell({ inboxHref }: { inboxHref: string; variant?: "menu" | "link" }) {
  const router = useRouter();
  const unreadQuery = useUnreadNotificationCount();
  const list = useNotifications({ limit: 5 });
  const markRead = useMarkNotificationRead();
  const queryClient = useQueryClient();
  useEffect(() => {
    const token = apiClient.getAccessToken();
    if (!token) return;
    const socket = io(`${apiClient.origin}/notifications`, { auth: { token }, transports: ["websocket", "polling"], withCredentials: true });
    socket.on("notification:new", (item?: { type?: string }) => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (item?.type === "ASSESSMENT_PUBLISHED") void queryClient.invalidateQueries({ queryKey: ["assessments"] });
    });
    return () => { socket.disconnect(); };
  }, [queryClient]);
  const unread = unreadQuery.data?.count ?? 0;
  const items = list.data?.items ?? [];
  const label = unread ? `${unread} unread notifications` : "Notifications";

  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <button type="button" aria-label={label} className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#526176] transition hover:bg-[#F3F5F8] hover:text-[#17233D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36F21]/40 data-[state=open]:bg-[#FFF0E8] data-[state=open]:text-[#D85D18]">
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#F36F21] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">{unread > 99 ? "99+" : unread}</span>}
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" sideOffset={8} className="w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-[#E3E8EF] bg-white p-1.5 shadow-xl">
      <div className="flex items-center justify-between px-2.5 py-2">
        <div><p className="text-sm font-bold text-[#17233D]">Notifications</p><p className="text-xs text-[#64748B]">{unread} unread</p></div>
        <Link href={inboxHref} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-[#D85D18] hover:bg-[#FFF0E8]">View all</Link>
      </div>
      <div className="max-h-[min(24rem,65vh)] overflow-y-auto">
        {list.isLoading ? <p className="px-3 py-8 text-center text-sm text-[#64748B]">Loading updates…</p> : list.isError ? <button type="button" onClick={() => void list.refetch()} className="w-full px-3 py-8 text-center text-sm text-[#B54735]">Couldn&apos;t load updates. Retry</button> : items.length ? items.map((item) => <DropdownMenuItem key={item.id} onSelect={(event) => {
          event.preventDefault();
          if (!item.readAt) markRead.mutate(item.id);
          if (item.actionUrl?.startsWith("/")) router.push(item.actionUrl);
        }} className={cn("cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2.5 focus:bg-[#F8FAFC]", !item.readAt && "bg-[#FFF8F3]")}>
          <span className={cn("mt-0.5 h-2 w-2 shrink-0 rounded-full", item.readAt ? "bg-transparent" : "bg-[#F36F21]")} />
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-[#17233D]">{item.title}</span><span className="mt-0.5 block line-clamp-2 text-xs leading-relaxed text-[#64748B]">{item.message}</span><span className="mt-1 block text-[11px] text-[#8793A3]">{formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}</span></span>
        </DropdownMenuItem>) : <div className="px-3 py-8 text-center"><CheckCheck className="mx-auto h-5 w-5 text-[#F36F21]" /><p className="mt-2 text-sm font-medium text-[#17233D]">You’re all caught up</p></div>}
      </div>
      <div className="border-t border-[#E8ECF1] px-2 py-1.5"><Link href={inboxHref} className="block rounded-lg px-2 py-2 text-center text-sm font-semibold text-[#17233D] hover:bg-[#F3F5F8]">Open notification inbox</Link></div>
    </DropdownMenuContent>
  </DropdownMenu>;
}

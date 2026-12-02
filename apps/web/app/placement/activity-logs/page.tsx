/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useState } from 'react';
import { Activity, Search } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { usePlacementActivity } from '@/features/placement-operations/hooks';
import { PlacementPageHeader, placementCard, placementInput } from '@/features/placement-operations/components/placement-ui';

export default function PlacementActivityLogsPage() {
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [filters, setFilters] = useState({ search: '', action: '' });
  const [page, setPage] = useState(1);
  const query = usePlacementActivity({ page: String(page), limit: '25', ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) });
  const rows = query.data?.items ?? [];

  return (
    <div className="space-y-6 pb-8">
      <PlacementPageHeader section="Insights" context="Institutional Performance" title="Activity Logs" description="Review a chronological audit trail of Placement Officer actions and updates." icon={Activity} />
      <Card className={`${placementCard} overflow-hidden`}>
        <CardHeader className="border-b border-slate-100 px-5 py-4 sm:px-6">
          <CardTitle className="text-base text-[#10264A]">Placement activity</CardTitle>
          <form className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={(event) => { event.preventDefault(); setPage(1); setFilters({ search, action }); }}>
            <label className="relative">
              <span className="sr-only">Search action or record</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input className={`${placementInput} pl-10`} placeholder="Search action or record" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <label><span className="sr-only">Action type</span><input className={placementInput} placeholder="Action type (e.g. OFFER_RELEASED)" value={action} onChange={(event) => setAction(event.target.value)} /></label>
            <Button type="submit" className="h-11 rounded-xl bg-[#10264A] px-5 text-white hover:bg-[#1A3765]">Filter</Button>
          </form>
        </CardHeader>
        <CardContent className="p-0">
          {query.isLoading ? <div aria-busy="true" className="space-y-3 p-5">{[0, 1, 2].map((item) => <div key={item} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}</div> : query.isError ? <div role="alert" className="p-8 text-center text-sm text-rose-700">Audit records could not be loaded. <button className="font-semibold underline" onClick={() => void query.refetch()}>Try again</button></div> : rows.length === 0 ? <div className="px-6 py-14 text-center"><Activity className="mx-auto h-7 w-7 text-slate-300" /><p className="mt-3 text-sm font-semibold text-[#10264A]">No activity matches these filters</p><p className="mt-1 text-sm text-slate-500">Try a different action or search term.</p></div> : <div className="divide-y divide-slate-100">{rows.map((row: any) => <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:px-6"><div className="flex min-w-0 items-start gap-3"><span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF2EA] text-[#E85C18]"><Activity className="h-4 w-4" aria-hidden="true" /></span><div className="min-w-0"><p className="font-semibold text-[#10264A]">{row.action.replaceAll('_', ' ')}</p><p className="truncate text-sm text-slate-500">{row.resourceType}{row.resourceId ? ` · ${row.resourceId}` : ''}</p><p className="text-xs text-slate-400">{row.actor?.name || 'Former user'} · Placement Officer</p></div></div><time className="shrink-0 text-xs text-slate-500">{new Date(row.createdAt).toLocaleString()}</time></article>)}</div>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm text-slate-500 sm:px-6">
            <span>{query.data?.total ?? 0} records</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg">Previous</Button>
              <span className="min-w-16 text-center tabular-nums">{page} / {query.data?.totalPages ?? 1}</span>
              <Button variant="outline" size="sm" disabled={page >= (query.data?.totalPages ?? 1)} onClick={() => setPage(page + 1)} className="rounded-lg">Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

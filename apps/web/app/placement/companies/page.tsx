/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useMemo, useState } from 'react';
import { Building2, Check, Edit3, Globe2, MapPin, Plus, Search, Users, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { apiClient } from '@/lib/api-client';
import { usePlacementCompanies } from '@/features/placement-operations/hooks';
import { PlacementPageHeader, PlacementStatusBadge, placementCard, placementInput, placementTableHead, placementTableRow } from '@/features/placement-operations/components/placement-ui';

type CompanyForm = { name: string; industry: string; location: string; website: string; contactName: string; contactEmail: string; contactPhone: string };
const emptyForm: CompanyForm = { name: '', industry: '', location: '', website: '', contactName: '', contactEmail: '', contactPhone: '' };
const fields: { key: keyof CompanyForm; label: string; placeholder: string; type?: string }[] = [
  { key: 'name', label: 'Company name', placeholder: 'e.g. Acme Technologies' },
  { key: 'industry', label: 'Industry', placeholder: 'e.g. Information Technology' },
  { key: 'location', label: 'Location', placeholder: 'City, country' },
  { key: 'website', label: 'Website', placeholder: 'https://company.com', type: 'url' },
  { key: 'contactName', label: 'HR contact', placeholder: 'Contact person' },
  { key: 'contactEmail', label: 'HR email', placeholder: 'name@company.com', type: 'email' },
  { key: 'contactPhone', label: 'HR phone', placeholder: '+91 00000 00000', type: 'tel' },
];

export default function PlacementCompaniesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = usePlacementCompanies();
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [editing, setEditing] = useState<any>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CompanyForm>(emptyForm);

  const mutation = useMutation({
    mutationFn: () => editing?.id
      ? apiClient.patch(`/placement/companies/${editing.id}`, form)
      : apiClient.post('/placement/companies', form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['placement', 'companies'] });
      setEditing(null);
      setFormOpen(false);
      setForm(emptyForm);
    },
  });

  const allRows = useMemo(() => data?.items ?? [], [data?.items]);
  const industries = useMemo(() => [...new Set(allRows.map((row: any) => row.industry).filter(Boolean))].sort(), [allRows]);
  const statuses = useMemo(() => [...new Set(allRows.map((row: any) => row.status).filter(Boolean))].sort(), [allRows]);
  const rows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return allRows.filter((item: any) => {
      const matchesSearch = !needle || `${item.name} ${item.industry} ${item.location} ${item.contactName} ${item.contactEmail} ${(item.recruiters ?? []).map((r: any) => `${r.fullName} ${r.email}`).join(' ')}`.toLocaleLowerCase().includes(needle);
      return matchesSearch && (industry === 'ALL' || item.industry === industry) && (status === 'ALL' || item.status === status);
    });
  }, [allRows, industry, search, status]);
  const recruiterCount = allRows.reduce((sum: number, row: any) => sum + (row.recruiters?.length ?? 0), 0);
  const driveCount = allRows.reduce((sum: number, row: any) => sum + (row.driveCount ?? 0), 0);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setFormOpen(true); };
  const openEdit = (row: any) => {
    setEditing(row);
    setForm({ name: row.name ?? '', industry: row.industry ?? '', location: row.location ?? '', website: row.website ?? '', contactName: row.contactName ?? '', contactEmail: row.contactEmail ?? '', contactPhone: row.contactPhone ?? '' });
    setFormOpen(true);
  };

  return (
    <div className="space-y-6 pb-8">
      <PlacementPageHeader
        section="Recruitment"
        context="Recruitment Management"
        title="Companies & Recruiters"
        description="Manage company profiles, recruiter contacts and the organizations connected to your placement drives."
        icon={Building2}
        action={<Button onClick={openCreate} className="h-11 rounded-xl bg-[#F15A24] px-4 font-semibold text-white shadow-sm hover:bg-[#D94712] focus-visible:ring-4 focus-visible:ring-orange-200"><Plus className="mr-2 h-4 w-4" />Add Company</Button>}
      />

      <section aria-label="Directory summary" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Summary icon={Building2} label="Company profiles" value={allRows.length} />
        <Summary icon={Users} label="Recruiter accounts" value={recruiterCount} />
        <Summary icon={Globe2} label="Connected drives" value={driveCount} />
      </section>

      <Card className={`${placementCard} overflow-hidden`}>
        <CardHeader className="gap-4 border-b border-slate-100 px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base text-[#10264A]">Company directory</CardTitle>
              <p className="mt-1 text-sm text-[#64748B]">Company records include registered profiles and organizations appearing in placement drives.</p>
            </div>
            <span className="text-sm font-medium text-slate-500">{rows.length} {rows.length === 1 ? 'company' : 'companies'}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(240px,1fr)_minmax(160px,210px)_minmax(140px,180px)]">
            <label className="relative">
              <span className="sr-only">Search company, recruiter or email</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input className={`${placementInput} pl-10`} placeholder="Search company, recruiter or email" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <label>
              <span className="sr-only">Filter by industry</span>
              <select className={placementInput} value={industry} onChange={(event) => setIndustry(event.target.value)}>
                <option value="ALL">All industries</option>
                {industries.map((item: any) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by status</span>
              <select className={placementInput} value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="ALL">All statuses</option>
                {statuses.map((item: any) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-5" aria-busy="true">{[0, 1, 2, 3].map((item) => <div key={item} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}</div>
          ) : isError ? (
            <div role="alert" className="px-6 py-12 text-center">
              <p className="font-semibold text-rose-800">Company records could not be loaded.</p>
              <Button variant="outline" onClick={() => void refetch()} className="mt-3 rounded-xl">Try again</Button>
            </div>
          ) : rows.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><Building2 className="h-5 w-5" /></span>
              <p className="mt-3 text-sm font-semibold text-[#10264A]">{allRows.length ? 'No companies match these filters' : 'No company records yet'}</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{allRows.length ? 'Try a different search or clear the filters.' : 'Add a company profile to keep recruiter contacts and placement activity together.'}</p>
              {allRows.length > 0 ? <Button variant="outline" className="mt-4 rounded-xl" onClick={() => { setSearch(''); setIndustry('ALL'); setStatus('ALL'); }}>Clear filters</Button> : <Button className="mt-4 rounded-xl bg-[#F15A24] hover:bg-[#D94712]" onClick={openCreate}><Plus className="mr-2 h-4 w-4" />Add Company</Button>}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-left text-sm">
                <thead className={placementTableHead}><tr>{['Company', 'Industry & location', 'HR contact', 'Recruiter accounts', 'Drives', 'Status', ''].map((label) => <th key={label} scope="col" className="px-5 py-3.5">{label}</th>)}</tr></thead>
                <tbody>
                  {rows.map((row: any) => (
                    <tr key={row.id ?? row.name} className={placementTableRow}>
                      <td className="px-5 py-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF2EA] text-[#E85C18]"><Building2 className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                          <div className="min-w-0"><p className="max-w-[230px] truncate font-semibold text-[#10264A]">{row.name}</p>{row.website ? <a className="inline-flex max-w-[230px] items-center gap-1 truncate text-xs text-slate-500 hover:text-[#E85C18]" href={row.website.startsWith('http') ? row.website : `https://${row.website}`} target="_blank" rel="noreferrer"><Globe2 className="h-3 w-3 shrink-0" />{row.website}</a> : <p className="text-xs text-slate-500">{row.isRegistered ? 'Company profile' : 'From placement drives'}</p>}</div>
                        </div>
                      </td>
                      <td className="px-5 py-4"><p className="font-medium text-[#334155]">{row.industry || 'Not specified'}</p><p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3" />{row.location || 'Location not recorded'}</p></td>
                      <td className="px-5 py-4"><p className="font-medium text-[#334155]">{row.contactName || 'Not provided'}</p><p className="mt-1 max-w-[200px] truncate text-xs text-slate-500">{row.contactEmail || row.contactPhone || 'No contact details'}</p></td>
                      <td className="px-5 py-4">{row.recruiters?.length ? <div className="space-y-2">{row.recruiters.slice(0, 2).map((recruiter: any) => <div key={recruiter.id} className="max-w-[220px]"><p className="truncate font-medium text-[#334155]">{recruiter.fullName}</p><p className="truncate text-xs text-slate-500">{recruiter.email}</p></div>)}{row.recruiters.length > 2 && <p className="text-xs font-medium text-[#E85C18]">+{row.recruiters.length - 2} more</p>}</div> : <span className="text-slate-400">No accounts linked</span>}</td>
                      <td className="px-5 py-4 font-semibold tabular-nums text-[#334155]">{row.driveCount ?? 0}</td>
                      <td className="px-5 py-4"><PlacementStatusBadge status={row.status || (row.isRegistered ? 'Active' : 'Imported')} /></td>
                      <td className="px-5 py-4">{row.id && <Button variant="outline" size="sm" onClick={() => openEdit(row)} className="h-9 rounded-lg border-slate-200 text-[#334155] hover:border-orange-200 hover:text-[#E85C18]"><Edit3 className="mr-1.5 h-3.5 w-3.5" />Edit</Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={(open) => { if (!mutation.isPending) setFormOpen(open); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-[#10264A]">{editing?.id ? 'Edit company' : 'Add company'}</DialogTitle>
            <DialogDescription>Keep company details and the primary HR contact up to date. These records are shared with placement drives.</DialogDescription>
          </DialogHeader>
          <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
            <section className="grid gap-4 sm:grid-cols-2">
              {fields.map(({ key, label, placeholder, type }) => (
                <label key={key} className={`grid gap-1.5 text-sm font-medium text-[#334155] ${key === 'name' || key === 'website' ? 'sm:col-span-2' : ''}`}>
                  {label}{key === 'name' && <span className="ml-1 text-rose-600" aria-label="required">*</span>}
                  <Input required={key === 'name'} type={type ?? 'text'} placeholder={placeholder} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} className={placementInput} />
                </label>
              ))}
            </section>
            {mutation.isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">Could not save this company. Check the details and try again.</p>}
            {editing?.id && <p className="text-xs leading-5 text-slate-500">Changing the company name also updates matching placement drives and recruiter links.</p>}
            <DialogFooter className="gap-2 border-t border-slate-100 pt-4 sm:space-x-0">
              <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setFormOpen(false)} className="rounded-xl"><X className="mr-1.5 h-4 w-4" />Cancel</Button>
              <Button type="submit" disabled={mutation.isPending || !form.name.trim()} className="rounded-xl bg-[#F15A24] text-white hover:bg-[#D94712]">{mutation.isPending ? 'Saving…' : <><Check className="mr-1.5 h-4 w-4" />Save company</>}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Summary({ icon: Icon, label, value }: { icon: typeof Building2; label: string; value: number }) {
  return (
    <div className={`${placementCard} flex items-center gap-3.5 px-4 py-4`}>
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F7F8FA] text-[#64748B]"><Icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
      <div><p className="text-xl font-bold leading-6 tabular-nums text-[#10264A]">{value}</p><p className="mt-0.5 text-xs font-medium text-[#64748B]">{label}</p></div>
    </div>
  );
}

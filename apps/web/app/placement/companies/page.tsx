/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Building2, Check, Edit3, Globe2, MapPin, Plus, Search, Users, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { apiClient } from '@/lib/api-client';
import { usePlacementCompanies } from '@/features/placement-operations/hooks';
import { PlacementPageHeader, PlacementStatusBadge, placementCard, placementInput, placementTableHead, placementTableRow } from '@/features/placement-operations/components/placement-ui';

type HRContact = { name: string; email: string; phone: string; title: string };
type CompanyForm = { name: string; industry: string; location: string; website: string; logoUrl: string; size: string; description: string; contactName: string; contactEmail: string; contactPhone: string; hrContacts: HRContact[]; status: 'ACTIVE' | 'INACTIVE' };
const emptyForm: CompanyForm = { name: '', industry: '', location: '', website: '', logoUrl: '', size: '', description: '', contactName: '', contactEmail: '', contactPhone: '', hrContacts: [], status: 'ACTIVE' };
const fields: { key: Exclude<keyof CompanyForm, 'hrContacts' | 'status'>; label: string; placeholder: string; type?: string }[] = [
  { key: 'name', label: 'Company name', placeholder: 'e.g. Acme Technologies' },
  { key: 'industry', label: 'Industry', placeholder: 'e.g. Information Technology' },
  { key: 'location', label: 'Location', placeholder: 'City, country' },
    { key: 'website', label: 'Website', placeholder: 'https://company.com', type: 'url' },
    { key: 'logoUrl', label: 'Logo URL', placeholder: 'https://company.com/logo.png', type: 'url' },
    { key: 'size', label: 'Company size', placeholder: 'e.g. 500–1,000 employees' },
  { key: 'contactName', label: 'HR contact', placeholder: 'Contact person' },
  { key: 'contactEmail', label: 'HR email', placeholder: 'name@company.com', type: 'email' },
  { key: 'contactPhone', label: 'HR phone', placeholder: '+91 00000 00000', type: 'tel' },
];

export default function PlacementCompaniesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = usePlacementCompanies({ search, page: String(page), limit: '25', sort, ...(industry !== 'ALL' ? { industry } : {}), ...(status !== 'ALL' ? { status } : {}) });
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
  const industries = data?.industries ?? [];
  const rows = allRows;
  const recruiterCount = data?.summary?.recruiters ?? 0;
  const driveCount = data?.summary?.drives ?? 0;

  const openCreate = () => { setEditing(null); setForm(emptyForm); setFormOpen(true); };
  const openEdit = (row: any) => {
    setEditing(row);
    setForm({ ...emptyForm, name: row.name ?? '', industry: row.industry ?? '', location: row.location ?? '', website: row.website ?? '', logoUrl: row.logoUrl ?? '', size: row.size ?? '', description: row.description ?? '', contactName: row.contactName ?? '', contactEmail: row.contactEmail ?? '', contactPhone: row.contactPhone ?? '', hrContacts: row.hrContacts ?? [], status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE' });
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
        <Summary icon={Building2} label="Company profiles" value={data?.summary?.companyProfiles ?? 0} />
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
            <span className="text-sm font-medium text-slate-500">{data?.total ?? 0} {data?.total === 1 ? 'company' : 'companies'}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(240px,1fr)_minmax(160px,210px)_minmax(140px,180px)]">
            <label className="relative">
              <span className="sr-only">Search company, recruiter or email</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input className={`${placementInput} pl-10`} placeholder="Search company, recruiter or email" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
            </label>
            <label>
              <span className="sr-only">Filter by industry</span>
              <select className={placementInput} value={industry} onChange={(event) => { setIndustry(event.target.value); setPage(1); }}>
                <option value="ALL">All industries</option>
                {industries.map((item: any) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by status</span>
              <select className={placementInput} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
                <option value="ALL">All statuses</option>
                <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
              </select>
            </label>
            <label className="sm:col-span-3"><span className="sr-only">Sort companies</span><select className={placementInput} value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="name">Sort by name</option><option value="industry">Sort by industry</option><option value="recent">Recent drive activity</option></select></label>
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
              {data?.total ? <Button variant="outline" className="mt-4 rounded-xl" onClick={() => { setSearch(''); setIndustry('ALL'); setStatus('ALL'); setSort('name'); setPage(1); }}>Clear filters</Button> : <Button className="mt-4 rounded-xl bg-[#F15A24] hover:bg-[#D94712]" onClick={openCreate}><Plus className="mr-2 h-4 w-4" />Add Company</Button>}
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
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FFF2EA] text-[#E85C18]">{row.logoUrl ? <img src={row.logoUrl} alt="" className="h-full w-full object-contain" /> : <Building2 className="h-[18px] w-[18px]" aria-hidden="true" />}</span>
                          <div className="min-w-0"><p className="max-w-[230px] truncate font-semibold text-[#10264A]">{row.id ? <Link href={`/placement/companies/${row.id}`} className="hover:text-[#E85C18]">{row.name}</Link> : row.name}</p>{row.website ? <a className="inline-flex max-w-[230px] items-center gap-1 truncate text-xs text-slate-500 hover:text-[#E85C18]" href={row.website.startsWith('http') ? row.website : `https://${row.website}`} target="_blank" rel="noreferrer"><Globe2 className="h-3 w-3 shrink-0" />{row.website}</a> : <p className="text-xs text-slate-500">{row.isRegistered ? 'Company profile' : 'From placement drives'}</p>}</div>
                        </div>
                      </td>
                      <td className="px-5 py-4"><p className="font-medium text-[#334155]">{row.industry || 'Not specified'}</p><p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3" />{row.location || 'Location not recorded'}</p>{row.size && <p className="mt-1 text-xs text-slate-500">{row.size}</p>}</td>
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
        {!isLoading && !isError && (data?.totalPages ?? 1) > 1 && <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 sm:px-6"><span className="text-xs text-slate-500">Page {data.page} of {data.totalPages}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-lg">Previous</Button><Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage((current) => Math.min(data.totalPages, current + 1))} className="rounded-lg">Next</Button></div></div>}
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
            {editing?.id && <label className="grid max-w-xs gap-1.5 text-sm font-medium text-[#334155]">Company status<select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as CompanyForm['status'] }))} className={placementInput}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select><span className="text-xs font-normal text-slate-500">Deactivation preserves existing drives and applications.</span></label>}
            <label className="grid gap-1.5 text-sm font-medium text-[#334155]">Description<textarea maxLength={2000} rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className={`${placementInput} h-auto py-2`} /></label>
            <section className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-[#10264A]">HR contacts</h3><Button type="button" variant="outline" size="sm" onClick={() => setForm((current) => ({ ...current, hrContacts: [...current.hrContacts, { name: '', email: '', phone: '', title: '' }] }))} className="rounded-lg">Add contact</Button></div>
              {form.hrContacts.map((contact, index) => <div key={index} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
                {(['name', 'email', 'phone', 'title'] as const).map((key) => <label key={key} className="grid gap-1 text-xs font-medium capitalize text-slate-600">{key}<Input type={key === 'email' ? 'email' : 'text'} required={key === 'name' || key === 'email'} value={contact[key]} onChange={(event) => setForm((current) => ({ ...current, hrContacts: current.hrContacts.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: event.target.value } : item) }))} className={placementInput} /></label>)}
                <Button type="button" variant="ghost" size="sm" onClick={() => setForm((current) => ({ ...current, hrContacts: current.hrContacts.filter((_, itemIndex) => itemIndex !== index) }))} className="text-rose-700 sm:col-span-2">Remove contact</Button>
              </div>)}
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

/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useMemo, useState } from 'react';
import { Building2, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api-client';
import { usePlacementCompanies } from '@/features/placement-operations/hooks';
import { useMutation, useQueryClient } from '@tanstack/react-query';

const inputClass = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100';

export default function PlacementCompaniesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = usePlacementCompanies();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ name: '', industry: '', location: '', website: '', contactName: '', contactEmail: '', contactPhone: '' });
  const mutation = useMutation({
    mutationFn: () => editing?.id ? apiClient.patch(`/placement/companies/${editing.id}`, form) : apiClient.post('/placement/companies', form),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['placement', 'companies'] }); setEditing(null); setFormOpen(false); setForm({ name: '', industry: '', location: '', website: '', contactName: '', contactEmail: '', contactPhone: '' }); },
  });
  const rows = useMemo(() => (data?.items ?? []).filter((item: any) => `${item.name} ${item.industry} ${item.location} ${item.contactName} ${item.contactEmail} ${(item.recruiters ?? []).map((r: any) => r.fullName + ' ' + r.email).join(' ')}`.toLowerCase().includes(search.toLowerCase())), [data, search]);
  const startEdit = (row: any) => { setEditing(row); setFormOpen(true); setForm({ name: row.name, industry: row.industry ?? '', location: row.location ?? '', website: row.website ?? '', contactName: row.contactName ?? '', contactEmail: row.contactEmail ?? '', contactPhone: row.contactPhone ?? '' }); };

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-medium text-[#f15a24]">Recruitment</p><h1 className="mt-1 text-2xl font-bold text-[#172b4d]">Companies &amp; Recruiters</h1><p className="mt-1 text-sm text-slate-500">Company records are combined with companies found in placement drives and recruiter accounts.</p></div><Button onClick={() => { setEditing(null); setFormOpen(true); setForm({ name: '', industry: '', location: '', website: '', contactName: '', contactEmail: '', contactPhone: '' }); }} className="rounded-lg bg-[#ff5a1f] hover:bg-[#ed4e17]"><Plus className="mr-2 h-4 w-4"/>Add company</Button></header>
    <Card className="rounded-2xl"><CardHeader className="pb-3"><CardTitle className="text-base">Company directory</CardTitle><div className="relative mt-3 max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"/><input className={`${inputClass} w-full pl-9`} placeholder="Search company, recruiter, email" value={search} onChange={(e) => setSearch(e.target.value)}/></div></CardHeader><CardContent className="p-0">
      {isLoading ? <div className="p-6 text-sm text-slate-500">Loading company recordsâ€¦</div> : isError ? <div className="p-6 text-sm text-rose-700">Company records could not be loaded. <button className="underline" onClick={() => void refetch()}>Retry</button></div> : rows.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No matching companies were found.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Company','Industry / Location','HR contact','Recruiters','Drives','Status',''].map((x)=><th key={x} className="px-5 py-3 font-semibold">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row:any)=><tr key={row.id ?? row.name} className="hover:bg-slate-50/60"><td className="px-5 py-4"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#f15a24]"><Building2 className="h-4 w-4"/></span><div><p className="font-semibold text-[#172b4d]">{row.name}</p><a className="text-xs text-slate-500 hover:text-[#f15a24]" href={row.website?.startsWith('http') ? row.website : row.website ? `https://${row.website}` : undefined}>{row.website || (row.isRegistered ? 'Company profile' : 'From placement drives')}</a></div></div></td><td className="px-5 py-4 text-slate-600">{row.industry || 'â€”'}<div className="text-xs text-slate-400">{row.location || 'Location not recorded'}</div></td><td className="px-5 py-4 text-slate-600">{row.contactName || 'â€”'}<div className="text-xs text-slate-400">{row.contactEmail || row.contactPhone || ''}</div></td><td className="px-5 py-4 text-slate-600">{row.recruiters?.length ? row.recruiters.map((r:any)=><div key={r.id}>{r.fullName}<span className="block text-xs text-slate-400">{r.email}</span></div>) : 'No recruiter accounts linked'}</td><td className="px-5 py-4">{row.driveCount}</td><td className="px-5 py-4"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{row.status}</span></td><td className="px-5 py-4">{row.id && <button className="font-semibold text-[#f15a24] hover:underline" onClick={() => startEdit(row)}>Edit</button>}</td></tr>)}</tbody></table></div>}
    </CardContent></Card>
    {editing !== null && <p className="text-sm text-slate-500">Editing {editing.name}. Updates to the company name will also update matching drives and recruiter company links.</p>}
    {formOpen && <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">{editing?.id ? 'Edit company' : 'Add company'}</CardTitle></CardHeader><CardContent><form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e)=>{e.preventDefault(); mutation.mutate();}}>{[['name','Company name'],['industry','Industry'],['location','Location'],['website','Website'],['contactName','HR contact'],['contactEmail','HR email'],['contactPhone','HR phone']].map(([key,label])=><label key={key} className="grid gap-1 text-xs font-semibold text-slate-600">{label}<input required={key==='name'} type={key==='contactEmail'?'email':'text'} className={inputClass} value={(form as any)[key]} onChange={(e)=>setForm({...form,[key]:e.target.value})}/></label>)}{mutation.isError && <p className="self-center text-sm text-rose-700">Could not save this company. Check the details and try again.</p>}<div className="flex items-end gap-2"><Button type="button" variant="outline" onClick={()=>{setEditing(null);setFormOpen(false);setForm({name:'',industry:'',location:'',website:'',contactName:'',contactEmail:'',contactPhone:''});}}>Cancel</Button><Button disabled={mutation.isPending} className="bg-[#ff5a1f] hover:bg-[#ed4e17]">{mutation.isPending?'Savingâ€¦':'Save company'}</Button></div></form></CardContent></Card>}
  </div>;
}

"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, Ban, CheckCircle2, ChevronDown, ChevronRight, Loader2, Pencil, Plus, Search, Tags } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { adminCard } from "@/features/admin-imports/components/import-ui";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type TaxonomySkill = { id: string; name: string; normalizedName: string; description?: string; active: boolean; synonyms: string[]; clusterId?: string; clusterName?: string };
type Cluster = { id: string; name: string; description?: string };
type SkillForm = { name: string; description: string; clusterId: string; synonyms: string };
type RoleMapping = { id: string; roleName: string; skillId: string; skillName: string; recommendedLevel: number; importance: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"; active: boolean };
type RoleTaxonomy = { roleName: string; mappings: RoleMapping[] };
const input = "h-10 w-full rounded-xl border border-[#DCE3EC] bg-white px-3 text-sm text-[#142B4D] outline-none transition focus:border-[#FF6B1A]/50 focus:ring-2 focus:ring-[#FF6B1A]/15";
const emptyForm: SkillForm = { name: "", description: "", clusterId: "", synonyms: "" };

export default function AdminTaxonomyPage() {
  const [search, setSearch] = React.useState("");
  const [activeFilter, setActiveFilter] = React.useState("ACTIVE");
  const [clusterFilter, setClusterFilter] = React.useState("");
  const [editing, setEditing] = React.useState<TaxonomySkill | null>(null);
  const [deactivating, setDeactivating] = React.useState<TaxonomySkill | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [view, setView] = React.useState<"skills" | "roles" | "clusters">("skills");
  const [selectedRole, setSelectedRole] = React.useState("Software Development");
  const [roleAssignments, setRoleAssignments] = React.useState<Record<string, { recommendedLevel: number; importance: RoleMapping["importance"] }>>({});
  const [clusterName, setClusterName] = React.useState("");
  const [clusterDescription, setClusterDescription] = React.useState("");
  const [editingCluster, setEditingCluster] = React.useState<Cluster | null>(null);
  const qc = useQueryClient();
  const skills = useQuery({ queryKey: ["admin", "taxonomy"], queryFn: () => apiClient.get<TaxonomySkill[]>("/admin/skills") });
  const clusters = useQuery({ queryKey: ["skills", "clusters"], queryFn: () => apiClient.get<Cluster[]>("/skills/clusters") });
  const roles = useQuery({ queryKey: ["admin", "taxonomy", "roles"], queryFn: () => apiClient.get<RoleTaxonomy[]>("/admin/skills/roles") });
  const selectedRoleData = roles.data?.find((role) => role.roleName === selectedRole);
  React.useEffect(() => {
    setRoleAssignments(Object.fromEntries((selectedRoleData?.mappings ?? []).map((mapping) => [mapping.skillId, { recommendedLevel: mapping.recommendedLevel, importance: mapping.importance }])));
  }, [selectedRole, selectedRoleData]);
  const refreshTaxonomy = () => { void qc.invalidateQueries({ queryKey: ["skills", "clusters"] }); void qc.invalidateQueries({ queryKey: ["admin", "taxonomy"] }); void qc.invalidateQueries({ queryKey: ["skills", "taxonomy"] }); };
  const saveRole = useMutation({
    mutationFn: () => apiClient.put(`/admin/skills/roles/${encodeURIComponent(selectedRole)}`, { mappings: Object.entries(roleAssignments).map(([skillId, value]) => ({ skillId, ...value })) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "taxonomy", "roles"] }); void qc.invalidateQueries({ queryKey: ["skills", "role-template"] }); toast.success(`${selectedRole} taxonomy saved`); },
    onError: (error) => toast.error("Couldn't save role taxonomy", { description: error instanceof ApiError ? error.message : undefined }),
  });
  const saveCluster = useMutation({
    mutationFn: () => editingCluster
      ? apiClient.patch(`/admin/skills/clusters/${editingCluster.id}`, { name: clusterName.trim(), description: clusterDescription.trim() })
      : apiClient.post("/admin/skills/clusters", { name: clusterName.trim(), description: clusterDescription.trim() }),
    onSuccess: () => { refreshTaxonomy(); setEditingCluster(null); setClusterName(""); setClusterDescription(""); toast.success("Skill cluster saved"); },
    onError: (error) => toast.error("Couldn't save cluster", { description: error instanceof ApiError ? error.message : undefined }),
  });
  const saveSkill = useMutation({
    mutationFn: (v: { id?: string; payload: SkillForm }) => {
      const synonyms = v.payload.synonyms.split(",").map((item) => item.trim()).filter(Boolean);
      const body = { name: v.payload.name.trim(), description: v.payload.description.trim(), clusterId: v.payload.clusterId || null, synonyms };
      return v.id ? apiClient.patch(`/admin/skills/${v.id}`, body) : apiClient.post("/admin/skills", body);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "taxonomy"] }); void qc.invalidateQueries({ queryKey: ["skills", "taxonomy"] }); setDialogOpen(false); setEditing(null); toast.success("Skill saved"); },
    onError: (error) => toast.error("Couldn't save this skill", { description: error instanceof ApiError ? error.message : "Please check the fields and retry." }),
  });
  const setSkillActive = useMutation({
    mutationFn: (skill: TaxonomySkill) => apiClient.patch(`/admin/skills/${skill.id}`, { active: !skill.active }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "taxonomy"] }); void qc.invalidateQueries({ queryKey: ["skills", "taxonomy"] }); toast.success("Taxonomy status updated"); },
    onError: (error) => toast.error("Couldn't update the skill", { description: error instanceof ApiError ? error.message : undefined }),
  });
  const visible = (skills.data ?? []).filter((skill) =>
    (activeFilter === "ALL" || (activeFilter === "ACTIVE" ? skill.active : !skill.active))
    && (!clusterFilter || skill.clusterId === clusterFilter)
    && `${skill.name} ${skill.normalizedName} ${skill.description ?? ""} ${skill.synonyms.join(" ")} ${skill.clusterName ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const openCreate = () => { setEditing(null); setDialogOpen(true); };
  const openEdit = (skill: TaxonomySkill) => { setEditing(skill); setDialogOpen(true); };

  return <div className="mx-auto w-full max-w-[1440px] space-y-5 pb-8">
    <header className="flex min-h-[150px] flex-col justify-between gap-5 rounded-2xl border border-[#E3E8EF] border-l-[3px] border-l-[#F36B21] bg-white px-5 py-5 shadow-sm sm:flex-row sm:items-center sm:px-7 sm:py-6">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.17em]"><span className="text-slate-500">Admin</span><ChevronRight className="h-3.5 w-3.5 text-[#F36B21]" aria-hidden="true" /><span className="text-[#F36B21]">Skills Taxonomy</span></nav>
        <div className="mt-4 flex min-w-0 items-center gap-4 sm:gap-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#183153] ring-1 ring-orange-100 sm:h-14 sm:w-14"><Tags className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" /></span>
          <span className="hidden h-12 w-px shrink-0 bg-slate-200 sm:block" aria-hidden="true" />
          <div className="min-w-0"><h1 className="text-2xl font-bold tracking-tight text-[#183153] sm:text-3xl lg:text-[2rem]">Skills Taxonomy</h1><p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-600 sm:text-[15px]">Manage canonical skills, aliases, and their existing clusters used across student profiles and placement matching.</p></div>
        </div>
      </div>
      {view === "skills" && <button type="button" onClick={openCreate} className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-xl bg-[#F36B21] px-5 text-sm font-semibold text-white shadow-sm transition duration-150 hover:-translate-y-0.5 hover:bg-[#E85F17] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/35 focus-visible:ring-offset-2 sm:self-center"><Plus className="h-4 w-4" aria-hidden="true" />Add Skill</button>}
    </header>
    <nav aria-label="Taxonomy management" className="flex flex-wrap gap-2 rounded-2xl border border-[#E3E8EF] bg-white p-2 shadow-sm">
      {([['skills', 'Skills'], ['roles', 'Target roles'], ['clusters', 'Clusters']] as const).map(([key, label]) => <button key={key} type="button" onClick={() => setView(key)} aria-current={view === key ? "page" : undefined} className={cn("rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors", view === key ? "bg-[#FFF1E8] text-[#C24E00]" : "text-slate-600 hover:bg-slate-50")}>{label}</button>)}
    </nav>
    {view === "roles" && <section className={cn(adminCard, "space-y-4 p-5 sm:p-6")}>
      <div><h2 className="text-lg font-bold text-[#183153]">Target-role skill mappings</h2><p className="mt-1 text-sm text-slate-600">Map canonical skills to role templates. Shared skills can belong to multiple roles, each with its own recommended level and importance.</p></div>
      <label className="block max-w-md space-y-1.5 text-sm font-semibold text-[#142B4D]">Target role<select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)} className={input}>{["Software Development", "Data", "Software Testing"].map((role) => <option key={role}>{role}</option>)}</select></label>
      {roles.isLoading || skills.isLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading role mappings…</p> : roles.isError || skills.isError ? <ErrorState onRetry={() => { void roles.refetch(); void skills.refetch(); }} /> : <>
        <p className="text-sm text-slate-500">{Object.keys(roleAssignments).length} mapped skills · {selectedRoleData?.mappings.length ?? 0} currently saved</p>
        <div className="overflow-x-auto rounded-xl border border-[#E8EDF3]"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Mapped</th><th className="px-4 py-3">Canonical skill</th><th className="px-4 py-3">Cluster</th><th className="px-4 py-3">Recommended level</th><th className="px-4 py-3">Importance</th></tr></thead><tbody className="divide-y divide-[#E8EDF3]">{(skills.data ?? []).filter((skill) => skill.active).map((skill) => { const mapping = roleAssignments[skill.id]; return <tr key={skill.id}><td className="px-4 py-3"><input aria-label={`Map ${skill.name} to ${selectedRole}`} type="checkbox" checked={Boolean(mapping)} onChange={(event) => setRoleAssignments((current) => { const next = { ...current }; if (event.target.checked) next[skill.id] = { recommendedLevel: 3, importance: "MEDIUM" }; else delete next[skill.id]; return next; })} className="h-4 w-4 accent-[#F36B21]" /></td><td className="px-4 py-3 font-semibold text-[#183153]">{skill.name}</td><td className="px-4 py-3 text-slate-600">{skill.clusterName ?? "Uncategorized"}</td><td className="px-4 py-3"><select disabled={!mapping} value={mapping?.recommendedLevel ?? 3} onChange={(event) => setRoleAssignments((current) => ({ ...current, [skill.id]: { ...current[skill.id], recommendedLevel: Number(event.target.value) } }))} className={cn(input, "h-9 max-w-[120px]")}>{[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level} / 5</option>)}</select></td><td className="px-4 py-3"><select disabled={!mapping} value={mapping?.importance ?? "MEDIUM"} onChange={(event) => setRoleAssignments((current) => ({ ...current, [skill.id]: { ...current[skill.id], importance: event.target.value as RoleMapping["importance"] } }))} className={cn(input, "h-9 max-w-[150px]")}>{["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((level) => <option key={level}>{level}</option>)}</select></td></tr>; })}</tbody></table></div>
        <div className="flex justify-end"><button type="button" disabled={saveRole.isPending} onClick={() => saveRole.mutate()} className="h-10 rounded-xl bg-[#F36B21] px-5 text-sm font-semibold text-white disabled:opacity-50">{saveRole.isPending ? "Saving…" : "Save role mappings"}</button></div>
      </>}
    </section>}
    {view === "clusters" && <section className={cn(adminCard, "space-y-5 p-5 sm:p-6")}>
      <div><h2 className="text-lg font-bold text-[#183153]">Skill clusters</h2><p className="mt-1 text-sm text-slate-600">Create categories and assign skills to them from the Skills tab.</p></div>
      <form className="grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-[1fr_1.5fr_auto]" onSubmit={(event) => { event.preventDefault(); if (clusterName.trim()) saveCluster.mutate(); }}>
        <input required maxLength={100} value={clusterName} onChange={(event) => setClusterName(event.target.value)} className={input} placeholder="Cluster name" />
        <input maxLength={500} value={clusterDescription} onChange={(event) => setClusterDescription(event.target.value)} className={input} placeholder="Description (optional)" />
        <div className="flex gap-2"><button type="submit" disabled={saveCluster.isPending} className="h-10 rounded-xl bg-[#F36B21] px-4 text-sm font-semibold text-white disabled:opacity-50">{editingCluster ? "Update" : "Add cluster"}</button>{editingCluster && <button type="button" onClick={() => { setEditingCluster(null); setClusterName(""); setClusterDescription(""); }} className="h-10 rounded-xl border px-3 text-sm">Cancel</button>}</div>
      </form>
      {clusters.isLoading ? <p className="py-6 text-center text-sm text-slate-500">Loading clusters…</p> : <div className="divide-y divide-[#E8EDF3]">{(clusters.data ?? []).map((cluster) => <div key={cluster.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-semibold text-[#183153]">{cluster.name}</p><p className="text-sm text-slate-500">{cluster.description || "No description"}</p></div><button type="button" onClick={() => { setEditingCluster(cluster); setClusterName(cluster.name); setClusterDescription(cluster.description ?? ""); }} className="h-9 rounded-lg border border-[#DCE3EC] px-3 text-sm font-semibold text-[#183153] hover:bg-slate-50">Edit</button></div>)}</div>}
    </section>}
    <section className={cn(adminCard, "overflow-hidden", view !== "skills" && "hidden")}>
      <div className="flex flex-col gap-3 border-b border-[#E8EDF3] bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:p-5">
        <label className="relative min-w-0 flex-1 sm:min-w-[240px] sm:max-w-[420px]"><span className="sr-only">Search skills, aliases, or canonical keys</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input value={search} onChange={(e) => setSearch(e.target.value)} className={cn(input, "pl-9")} placeholder="Search skill, alias, or canonical key" /></label>
        <Select value={activeFilter} onChange={setActiveFilter} options={[["ACTIVE", "Active skills"], ["INACTIVE", "Inactive skills"], ["ALL", "All skills"]]} label="Filter by status" />
        <Select value={clusterFilter} onChange={setClusterFilter} options={[["", "All clusters"], ...(clusters.data ?? []).map((cluster) => [cluster.id, cluster.name] as [string, string])]} label="Filter by cluster" />
        {skills.data && <span aria-live="polite" className="text-xs font-medium text-slate-500 sm:ml-auto">{visible.length} matching skill{visible.length === 1 ? "" : "s"}</span>}
      </div>
      {skills.isLoading ? <div className="overflow-hidden p-4 sm:p-5"><div className="mb-3 hidden grid-cols-5 gap-4 rounded-lg bg-slate-50 px-4 py-3 sm:grid">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-3 w-20" />)}</div><div className="divide-y divide-[#E8EDF3]">{Array.from({ length: 5 }, (_, i) => <div key={i} className="grid gap-3 py-4 sm:grid-cols-5 sm:items-center sm:px-4"><Skeleton className="h-5 w-36" /><Skeleton className="h-6 w-24" /><Skeleton className="h-5 w-32" /><Skeleton className="h-6 w-16" /><Skeleton className="h-8 w-28 sm:ml-auto" /></div>)}</div></div>
        : skills.isError ? <ErrorState onRetry={() => skills.refetch()} />
          : !visible.length ? <div className="flex flex-col items-center px-6 py-14 text-center"><span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Tags className="h-5 w-5" aria-hidden="true" /></span><p className="font-semibold text-[#183153]">No matching skills</p><p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">Try another search or adjust the status and cluster filters to find skills in the taxonomy.</p></div>
            : <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-[#E8EDF3] bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500"><tr><th className="px-5 py-3.5">Skill</th><th className="px-4 py-3.5">Cluster</th><th className="px-4 py-3.5">Aliases</th><th className="px-4 py-3.5">Status</th><th className="px-5 py-3.5 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-[#E8EDF3]">{visible.map((skill) => <tr key={skill.id} className="transition-colors hover:bg-slate-50/70">
                <td className="max-w-[420px] px-5 py-3.5"><p className="font-semibold text-[#183153]">{skill.name}</p><p className="mt-0.5 text-xs text-slate-500">{skill.normalizedName}</p></td>
                <td className="px-4 py-3.5"><span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{skill.clusterName ?? "Uncategorized"}</span></td>
                <td className="max-w-[280px] px-4 py-3.5">{skill.synonyms.length ? <div className="flex flex-wrap gap-1.5">{skill.synonyms.map((alias) => <span key={alias} className="inline-flex rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600">{alias}</span>)}</div> : <span className="text-slate-400">-</span>}</td>
                <td className="px-4 py-3.5"><span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", skill.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600")}>{skill.active ? "Active" : "Inactive"}</span></td>
                <td className="px-5 py-3.5 text-right"><div className="inline-flex items-center justify-end gap-1.5"><button type="button" onClick={() => openEdit(skill)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DCE3EC] px-2.5 text-xs font-semibold text-[#183153] transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/30"><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" disabled={setSkillActive.isPending} onClick={() => skill.active ? setDeactivating(skill) : setSkillActive.mutate(skill)} className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/30", skill.active ? "border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50")}>{skill.active ? <><Ban className="h-3.5 w-3.5" aria-hidden="true" />Deactivate</> : <><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Activate</>}</button></div></td>
              </tr>)}</tbody>
            </table></div>}
    </section>
    <p className="text-xs text-slate-500">Deactivated skills remain in historical records and are excluded from the active taxonomy returned to the application.</p>

    <SkillDialog key={`${dialogOpen}-${editing?.id ?? "new"}`} open={dialogOpen} skill={editing} clusters={clusters.data ?? []} clustersLoading={clusters.isLoading} pending={saveSkill.isPending} onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditing(null); }} onSave={(payload) => saveSkill.mutate({ id: editing?.id, payload })} />
    <Dialog open={!!deactivating} onOpenChange={(open) => { if (!open && !setSkillActive.isPending) setDeactivating(null); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle className="text-[#183153]">Deactivate this skill?</DialogTitle><DialogDescription><span className="font-semibold text-slate-700">{deactivating?.name}</span> will no longer appear in the active taxonomy. Historical records will be preserved.</DialogDescription></DialogHeader>
        <DialogFooter><button type="button" onClick={() => setDeactivating(null)} disabled={setSkillActive.isPending} className="h-10 rounded-xl border border-[#DCE3EC] px-4 text-sm font-semibold text-[#183153] disabled:opacity-50">Cancel</button><button type="button" disabled={!deactivating || setSkillActive.isPending} onClick={() => { if (deactivating) setSkillActive.mutate(deactivating, { onSuccess: () => setDeactivating(null) }); }} className="inline-flex h-10 items-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50">{setSkillActive.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Deactivate Skill</button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}

function Select({ value, onChange, options, label }: { value: string; onChange: (value: string) => void; options: [string, string][]; label: string }) {
  return <label className="relative min-w-0 sm:min-w-[160px]"><span className="sr-only">{label}</span><select value={value} onChange={(e) => onChange(e.target.value)} className={cn(input, "w-full appearance-none pr-9")}>{options.map(([v, optionLabel]) => <option key={v} value={v}>{optionLabel}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" /></label>;
}

function SkillDialog({ open, skill, clusters, clustersLoading, pending, onOpenChange, onSave }: { open: boolean; skill: TaxonomySkill | null; clusters: Cluster[]; clustersLoading: boolean; pending: boolean; onOpenChange: (open: boolean) => void; onSave: (payload: SkillForm) => void }) {
  const [form, setForm] = React.useState<SkillForm>(() => skill ? { name: skill.name, description: skill.description ?? "", clusterId: skill.clusterId ?? "", synonyms: skill.synonyms.join(", ") } : emptyForm);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-lg">
    <DialogHeader><DialogTitle className="text-[#142B4D]">{skill ? "Edit skill" : "Add canonical skill"}</DialogTitle><DialogDescription>Canonical names and aliases are used to normalize verified evidence into student skill profiles.</DialogDescription></DialogHeader>
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
      <label className="block space-y-1.5 text-sm font-semibold text-[#142B4D]">Skill name<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} placeholder="e.g. TypeScript" /></label>
      <label className="block space-y-1.5 text-sm font-semibold text-[#142B4D]">Description <span className="font-normal text-slate-500">(optional)</span><textarea maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="min-h-20 w-full rounded-xl border border-[#DCE3EC] px-3 py-2 text-sm font-normal outline-none focus:border-[#FF6B1A]/50" /></label>
      <label className="block space-y-1.5 text-sm font-semibold text-[#142B4D]">Cluster <span className="font-normal text-slate-500">(optional)</span><select value={form.clusterId} onChange={(e) => setForm({ ...form, clusterId: e.target.value })} disabled={clustersLoading} className={cn(input, "font-normal")}><option value="">No cluster</option>{clusters.map((cluster) => <option key={cluster.id} value={cluster.id}>{cluster.name}</option>)}</select></label>
      <label className="block space-y-1.5 text-sm font-semibold text-[#142B4D]">Aliases <span className="font-normal text-slate-500">(comma-separated)</span><input value={form.synonyms} onChange={(e) => setForm({ ...form, synonyms: e.target.value })} className={cn(input, "font-normal")} placeholder="e.g. TS, Type Script" /></label>
      <DialogFooter><button type="button" onClick={() => onOpenChange(false)} className="h-10 rounded-xl border border-[#DCE3EC] px-4 text-sm font-semibold text-[#142B4D]">Cancel</button><button type="submit" disabled={pending || !form.name.trim()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF6B1A] px-4 text-sm font-semibold text-white disabled:opacity-50">{pending && <Loader2 className="h-4 w-4 animate-spin" />}Save Skill</button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}

function ErrorState({ onRetry }: { onRetry: () => void }) { return <div className="flex flex-col items-center gap-3 px-6 py-12 text-center"><AlertCircle className="h-8 w-8 text-red-500" /><p className="font-semibold text-[#142B4D]">Could not load the taxonomy</p><button type="button" onClick={onRetry} className="rounded-lg border border-[#DCE3EC] px-3 py-2 text-sm font-semibold">Try again</button></div>; }

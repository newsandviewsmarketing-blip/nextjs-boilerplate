import Link from "next/link";
import styles from "./directory.module.css";
import CompanyLogo from "../components/CompanyLogo";
import AdminNav from "../components/AdminNav";
import FormMessage from "../../components/FormMessage";
import { getEffectiveAdminPermissions, requireAdminPermission } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
type Params = { q?: string; kind?: string; status?: string; error?: string; message?: string; category?: string; city?: string; page?: string; size?: string };
type Row = { key:string; kind:string; name:string; subtitle:string; location:string; status:string; publicStatus:string; pvmcStatus?:string; href:string; publicHref?:string; category?:string; logoUrl?:string|null };

const recordTypes: Record<string, string> = {
  account: "Account",
  managed_person: "Managed profile",
  company: "Company",
  clinic: "Clinic",
  laboratory: "Laboratory",
  job: "Job",
  product: "Product",
};

function StatusBadge({ value }: { value?: string }) {
  const label = value?.trim() || "—";
  return <span className={styles.badge} data-status={label.toLowerCase()}>
    {label.replaceAll("_", " ")}
  </span>;
}

export default async function AdminDirectoryPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const identity = await requireAdminPermission("directories.manage", "/admin/directory");
  const rights = await getEffectiveAdminPermissions(identity);
  const canEdit = identity.roles.includes("super_admin") && rights.has("directories.manage");
  const supabase = await createClient();
  const [profiles,vets,professionals,managed,companies,clinics,labs,jobs,products] = await Promise.all([
    supabase.from("profiles").select("id,full_name,email,primary_role,account_status,province,district,tehsil,city").limit(1500),
    supabase.from("veterinarian_profiles").select("user_id,verification_status,pvmc_verification_status,veterinary_sector,specialization"),
    supabase.from("professional_profiles").select("user_id,slug,professional_type,headline,verification_status,profile_visibility"),
    supabase.from("managed_people").select("id,full_name,profile_kind,contact_email,verification_status,pvmc_verification_status,is_published,province,district,tehsil,city,slug"),
    supabase.from("companies").select("id,canonical_name,business_type,verification_status,is_published,province,district,tehsil,city,slug,logo_url"),
    supabase.from("clinics").select("id,clinic_name,facility_type,verification_status,is_published,province,district,tehsil,city,slug"),
    supabase.from("laboratories").select("id,laboratory_name,laboratory_type,verification_status,is_published,province,district,tehsil,city,slug"),
    supabase.from("jobs").select("id,title,sector,verification_status,is_published,province,district,tehsil,city,slug").order("created_at",{ascending:false}).limit(1000),
    supabase.from("products").select("id,product_name,category,verification_status,is_published,slug").order("created_at",{ascending:false}).limit(1000),
  ]);
  const vetMap = new Map((vets.data ?? []).map((r) => [r.user_id,r]));
  const profMap = new Map((professionals.data ?? []).map((r) => [r.user_id,r]));
  const loc = (r: {province?:string|null;district?:string|null;tehsil?:string|null;city?:string|null}) => (r.city||r.tehsil||r.district||r.province) || "—";
  const rows: Row[] = [];
  for (const p of profiles.data ?? []) {
    const v = vetMap.get(p.id); const pr = profMap.get(p.id);
    const status = v?.verification_status || pr?.verification_status || p.account_status;
    rows.push({ key:`user-${p.id}`,kind:"account",name:p.full_name||p.email,category:v?.specialization||pr?.professional_type||p.primary_role,subtitle:`${p.email} · ${p.primary_role}${v?.veterinary_sector?` · ${v.veterinary_sector}`:""}`,location:loc(p),status:String(status||"—"),publicStatus:pr?String(pr.profile_visibility || "—"):"—",pvmcStatus:v?.pvmc_verification_status ?? undefined,href:`/admin/users/${p.id}`,publicHref:v?.verification_status==="approved"&&v?.pvmc_verification_status==="approved"?`/vets/${p.id}`:pr?.verification_status==="approved"?`/professionals/${pr.slug}`:undefined });
  }
  for (const r of managed.data ?? []) rows.push({ key:`managed-${r.id}`,kind:"managed_person",name:r.full_name,category:r.profile_kind,subtitle:`Staff-assisted ${r.profile_kind} · ${r.contact_email||"no client login"}`,location:loc(r),status:r.verification_status,publicStatus:r.is_published?"Published":"Not published",pvmcStatus:r.profile_kind==="veterinarian"?(r.pvmc_verification_status ?? undefined):undefined,href:`/admin/directory/managed_person/${r.id}`,publicHref:r.is_published?(r.profile_kind==="veterinarian"?`/vets/${r.id}`:`/professionals/${r.slug}`):undefined });
  for (const r of companies.data ?? []) rows.push({ key:`company-${r.id}`,kind:"company",name:r.canonical_name,logoUrl:r.logo_url,subtitle:r.business_type||"Company",location:loc(r),status:r.verification_status,publicStatus:r.is_published?"Published":"Not published",href:`/admin/directory/company/${r.id}`,publicHref:r.is_published?`/companies/${r.id}`:undefined });
  for (const r of clinics.data ?? []) rows.push({ key:`clinic-${r.id}`,kind:"clinic",name:r.clinic_name,subtitle:r.facility_type,location:loc(r),status:r.verification_status,publicStatus:r.is_published?"Published":"Not published",href:`/admin/directory/clinic/${r.id}`,publicHref:r.is_published?`/clinics/${r.slug}`:undefined });
  for (const r of labs.data ?? []) rows.push({ key:`lab-${r.id}`,kind:"laboratory",name:r.laboratory_name,subtitle:r.laboratory_type,location:loc(r),status:r.verification_status,publicStatus:r.is_published?"Published":"Not published",href:`/admin/directory/laboratory/${r.id}`,publicHref:r.is_published?`/labs/${r.slug}`:undefined });
  for (const r of jobs.data ?? []) rows.push({ key:`job-${r.id}`,kind:"job",name:r.title,subtitle:r.sector||"Job",location:loc(r),status:r.verification_status,publicStatus:r.is_published?"Published":"Not published",href:`/admin/directory/job/${r.id}`,publicHref:r.is_published?`/jobs/${r.slug}`:undefined });
  for (const r of products.data ?? []) rows.push({ key:`product-${r.id}`,kind:"product",name:r.product_name,subtitle:r.category||"Product",location:"—",status:r.verification_status,publicStatus:r.is_published?"Published":"Not published",href:`/admin/products/${r.id}`,publicHref:r.is_published?`/marketplace/${r.slug}`:undefined });

  const q = (params.q??"").toLowerCase().trim();
  const filtered = rows.filter((r) => (!q || `${r.name} ${r.category ?? ""} ${r.subtitle} ${r.location}`.toLowerCase().includes(q)) && (!params.kind||params.kind==="all"||r.kind===params.kind) && (!params.status||params.status==="all"||r.status===params.status) && (!params.category||(r.category||r.subtitle)===params.category) && (!params.city||r.location===params.city));
  const kinds = [...new Set(rows.map((r)=>r.kind))].sort();

  const size = [25,50,100].includes(Number(params.size)) ? Number(params.size) : 25;
  const pages = Math.max(1, Math.ceil(filtered.length/size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.page||"1",10)||1));
  const pageHref = (n:number) => "/admin/directory?"+new URLSearchParams(Object.entries({q:params.q,kind:params.kind,status:params.status,category:params.category,city:params.city,size:String(size),page:String(n)}).filter((entry):entry is [string,string]=>typeof entry[1]==="string")).toString();
  const scope = rows.filter(r=>!params.kind||params.kind==="all"||r.kind===params.kind);
  const categories = [...new Set(scope.map(r=>r.category||r.subtitle).filter(Boolean))].sort();
  const cities = [...new Set(scope.map(r=>r.location))].sort();
  const hasLoadError = [profiles, vets, professionals, managed, companies, clinics, labs, jobs, products]
    .some(result => result.error);
  const pending = rows.filter(row => row.status === "pending").length;
  const approved = rows.filter(row => row.status === "approved").length;
  const rejected = rows.filter(row => row.status === "rejected").length;
  const summary = [
    { label: "All records", count: rows.length, status: "all" },
    { label: "Pending review", count: pending, status: "pending" },
    { label: "Approved", count: approved, status: "approved" },
    { label: "Rejected", count: rejected, status: "rejected" },
  ];
  const activeStatus = params.status || "all";
  const viewTitle = params.kind === "company" ? "Company management" : "Master directory";

  return (
    <main className="vc-admin-page">
      <section className="section compact-section">
        <div className={"shell admin-control-layout " + styles.layout}>
          <div className="admin-control-sidebar"><AdminNav roles={identity.roles} /></div>
          <div className="admin-control-content vc-admin-main">
            <header className="vc-admin-toolbar">
              <div><h1>{viewTitle}</h1><p>Find records and open their review or publication settings.</p></div>
              <Link className="button button-secondary" href="/admin">Admin overview</Link>
            </header>
            <FormMessage error={params.error} message={params.message} />
            {hasLoadError && <p role="status" className="form-message form-message-error">
              Some records could not load. Counts and results may be incomplete.
            </p>}

            <nav className={styles.summary} aria-label="Directory status filters">
              {summary.map(item => (
                <Link key={item.status} href={"/admin/directory?status=" + item.status}
                  aria-current={activeStatus === item.status ? "true" : undefined}>
                  <span>{item.label}</span>
                  <strong>{item.count}</strong>
                </Link>
              ))}
            </nav>

            <section className={styles.panel} aria-labelledby="directory-results">
              <form className={styles.filters} method="get">
                <label className={styles.search}>Search
                  <input name="q" defaultValue={params.q ?? ""} placeholder="Name, email, category or city" type="search" />
                </label>
                <label>Record type
                  <select name="kind" defaultValue={params.kind ?? "all"}>
                    <option value="all">All types</option>
                    {kinds.map(kind => <option key={kind} value={kind}>{recordTypes[kind] ?? kind}</option>)}
                  </select>
                </label>
                <label>Status
                  <select name="status" defaultValue={activeStatus}>
                    <option value="all">All statuses</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="active">Active</option>
                  </select>
                </label>
                <label>Category
                  <select name="category" defaultValue={params.category ?? ""}>
                    <option value="">All categories</option>
                    {categories.map(category => <option key={category}>{category}</option>)}
                  </select>
                </label>
                <label>City
                  <select name="city" defaultValue={params.city ?? ""}>
                    <option value="">All cities</option>
                    {cities.map(city => <option key={city}>{city}</option>)}
                  </select>
                </label>
                <div className={styles.filterActions}>
                  <button className="button button-primary" type="submit">Apply filters</button>
                  <Link className="button button-secondary" href="/admin/directory">Reset</Link>
                </div>
                <label className={styles.pageSize}>Rows per page
                  <select name="size" defaultValue={String(size)}>
                    {[25, 50, 100].map(count => <option key={count} value={count}>{count}</option>)}
                  </select>
                </label>
              </form>

              <div className={styles.resultsHeading}>
                <h2 id="directory-results">Directory records</h2>
                <p>{filtered.length ? (page - 1) * size + 1 : 0}–{Math.min(page * size, filtered.length)} of {filtered.length}</p>
              </div>
              {filtered.length ? (
                <div className={styles.tableWrap} role="region" aria-label="Directory results table" tabIndex={0}>
                  <table className={styles.table}>
                    <thead><tr>
                      <th scope="col">Record</th><th scope="col">Category</th><th scope="col">City</th>
                      <th scope="col">Review / status</th><th scope="col">PVMC</th>
                      <th scope="col">Visibility</th><th scope="col">Actions</th>
                    </tr></thead>
                    <tbody>
                      {filtered.slice((page - 1) * size, page * size).map(row => {
                        const hasRecordActions = ["company", "managed_person", "clinic", "laboratory"].includes(row.kind);
                        const canReview = hasRecordActions && rights.has("profiles.review");
                        const canEditRecord = hasRecordActions && canEdit;
                        const recordActionsUrl = row.href + "?panel=record-actions";
                        return (
                          <tr key={row.key}>
                            <th scope="row">
                              <div className={styles.record}>
                                {row.kind === "company" && <span className={styles.logo} aria-hidden="true">
                                  {row.logoUrl && /^https?:\/\//i.test(row.logoUrl)
                                    ? <CompanyLogo src={row.logoUrl} name={row.name} />
                                    : row.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}
                                </span>}
                                <div><Link href={row.href}>{row.name}</Link><small>{recordTypes[row.kind] ?? row.kind}</small></div>
                              </div>
                            </th>
                            <td>{row.category || row.subtitle}</td>
                            <td>{row.location}</td>
                            <td><StatusBadge value={row.status} /></td>
                            <td><StatusBadge value={row.pvmcStatus} /></td>
                            <td><StatusBadge value={row.publicStatus} /></td>
                            <td>
                              <div className={styles.rowActions}>
                                <Link href={row.href}>View</Link>
                                {canEditRecord && row.kind === "company" &&
                                  <Link href={recordActionsUrl + "#company-editor"}>Edit</Link>}
                                {(canReview || (canEditRecord && row.kind !== "company")) && <Link href={recordActionsUrl}>
                                  {canReview && canEditRecord && row.kind !== "company" ? "Edit / review" : canReview ? "Review" : "Edit"}
                                </Link>}
                                {row.publicHref && <Link href={row.publicHref} target="_blank" rel="noopener noreferrer"
                                  aria-label={"Open public page for " + row.name + " (new tab)"}>Public page ↗</Link>}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p className={styles.empty}>{hasLoadError ? "No records available to display." : "No records match these filters."}</p>}
              {pages > 1 && <nav aria-label="Directory pagination" className={styles.pagination}>
                {page > 1 && <Link className="button button-secondary" href={pageHref(page - 1)}>Previous</Link>}
                <span>Page {page} of {pages}</span>
                {page < pages && <Link className="button button-secondary" href={pageHref(page + 1)}>Next</Link>}
              </nav>}
            </section>
          </div>
        </div>
      </section>
    </main>
  );
}

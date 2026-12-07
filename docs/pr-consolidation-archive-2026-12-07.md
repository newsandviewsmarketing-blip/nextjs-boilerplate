# PR consolidation archive — 7 December 2026

Exact source heads and retrieved diffs. Archive is not a merge or functional acceptance. Preserve production authentication freeze. No secrets intentionally included.

## PR #184: Make professional profiles easier to scan on phones and desktops

Head: 8e0632fa0501f22387db1a7da63a5ba3b638e544
Branch: improve/professional-directory-layout
Link: https://github.com/newsandviewsmarketing-blip/nextjs-boilerplate/pull/184
CI: [{"name":"Clinical add-on QA","status":"completed","conclusion":"success"},{"name":"VetConnect CI","status":"completed","conclusion":"success"}]

Give photo and text separate grid columns, prioritize experience and publicly shared education, and limit card summaries and skills. Place published affiliated veterinarian names near the top of clinic profiles. Keep demographic, credential, and publication rules in existing public projections.

### app/clinics/[slug]/page.tsx

```diff
@@ -315,7 +315,7 @@ async function loadClinic(
     return {
       ...membership,
       ...professional,
-      full_name: professional?.full_name ?? veterinarian?.veterinarian_name,
+      full_name: veterinarian?.veterinarian_name ?? professional?.full_name,
       vet_id: veterinarian?.veterinarian_user_id,
     };
   });
@@ -383,6 +383,9 @@ export default async function ClinicDetailPage({
 
   const { clinic, services, availability, exceptions, team } =
     pageData;
+  const primaryVeterinarian = team.find(member => member.vet_id && member.is_primary && member.full_name)
+    ?? team.find(member => member.vet_id && member.full_name);
+  const demoVeterinarian = clinic.is_sample ? team.find(member => member.is_primary && member.slug) : undefined;
   const identity = await getCurrentIdentity();
 
   const canClaim = Boolean(
@@ -447,6 +450,12 @@ export default async function ClinicDetailPage({
             </span>
 
             <h1>{clinic.clinic_name}</h1>
+            {primaryVeterinarian && <p><strong>{primaryVeterinarian.is_primary ? "Lead veterinarian:" : "Affiliated veterinarian:"}</strong>{" "}
+              <Link href={"/vets/" + encodeURIComponent(primaryVeterinarian.vet_id ?? "")}>{primaryVeterinarian.full_name}</Link>
+            </p>}
+            {demoVeterinarian && <p><strong>Demo veterinarian:</strong>{" "}
+              <Link href={"/professionals/" + demoVeterinarian.slug}>{demoVeterinarian.full_name}</Link>
+            </p>}
             {clinic.is_sample && <p role="status"><strong>Demo data only.</strong> Staff, fees and hours are examples. Booking is disabled.</p>}
             <p>
               {clinic.description ||
```

### app/professionals/[slug]/page.tsx

```diff
@@ -1,3 +1,4 @@
+import styles from "../professionals.module.css";
 import { demoProfessionals } from "@/app/demo/review-fixtures";
 import VetVerificationBadges from "../../components/VetVerificationBadges";
 import type { Metadata } from "next";
@@ -177,26 +178,30 @@ export default async function ProfessionalDetailPage({ params }: { params: Promi
     <main>
       <SiteHeader />
       <section className="page-hero professional-public-hero">
-        <div className="shell company-profile-hero">
-          <div className="company-mark company-profile-logo profile-photo-frame">
+        <div className={"shell " + styles.detailHero}>
+          <div className={styles.detailPhoto}>
             <ProfilePhoto imageUrl={profile.image_url} name={profile.full_name} fallback={initials(profile.full_name)} />
           </div>
           <div>
             <span className="section-kicker">{profile.is_sample ? "SAMPLE PROFESSIONAL PROFILE" : "VETCONNECT PROFESSIONAL"}</span>
             <h1>{profile.full_name}<VetVerificationBadges profileVerified={profile.profile_verified} /></h1>
+            {profile.years_experience > 0 && <p className={styles.experience}>{profile.years_experience} {profile.years_experience === 1 ? "year" : "years"} of experience</p>}
+            {(profile.city || profile.tehsil || profile.district || profile.province) && <p className={styles.location}>
+              {profile.city ? <Link href={"/professionals?" + new URLSearchParams({ city: profile.city })}>{profile.city}</Link>
+                : profile.tehsil || profile.district || profile.province}
+            </p>}
+            {education[0]?.degree && <p className={styles.degree}>{education[0].degree}</p>}
             <p>{profile.headline || profile.professional_type}</p>
             {profile.is_sample && <p role="status"><strong>Demo data only.</strong> This fictional profile illustrates the public fields and does not represent a verified person.</p>}
             <div className="profile-chips">
               <span>{profile.professional_type}</span>
-              <span>{profile.city || "Pakistan"}</span>
-              {profile.years_experience > 0 && <span>{profile.years_experience} {profile.years_experience === 1 ? "year" : "years"} of experience</span>}
             </div>
           </div>
         </div>
       </section>
 
       <section className="section compact-section">
-        <div className="shell professional-public-layout">
+        <div className={"shell professional-public-layout " + styles.detailContent}>
           <aside className="professional-public-sidebar">
             <article>
               <span className="section-kicker">CURRENT ROLE</span>
@@ -222,16 +227,11 @@ export default async function ProfessionalDetailPage({ params }: { params: Promi
           </aside>
 
           <div className="professional-public-main">
-            <article className="professional-timeline-card">
-              <span className="section-kicker">ABOUT</span>
-              <h2>Professional summary</h2>
-              <p>{profile.public_summary || profile.headline || "No public professional summary has been added yet."}</p>
-            </article>
 
             <article className="professional-timeline-card">
               <span className="section-kicker">EXPERIENCE</span>
               <h2>Professional experience</h2>
-              {experience.length === 0 ? <p>No public experience records.</p> : <div className="public-timeline-list">{experience.map((row) => <div key={row.id}><h3>{row.designation}</h3><p><b>{row.organization_name}</b></p><p>{formatDate(row.start_date)}{row.start_date ? " – " : ""}{row.is_current ? "Present" : formatDate(row.end_date)}</p>{row.responsibilities && <p>{row.responsibilities}</p>}{row.organization_source === "verified_membership" && <span className="status-pill status-approved">Verified organization link</span>}</div>)}</div>}
+              {experience.length === 0 ? <p>{profile.years_experience > 0 ? "Detailed work history has not been published." : "No public experience records."}</p> : <div className="public-timeline-list">{experience.map((row) => <div key={row.id}><h3>{row.designation}</h3><p><b>{row.organization_name}</b></p><p>{formatDate(row.start_date)}{row.start_date ? " – " : ""}{row.is_current ? "Present" : formatDate(row.end_date)}</p>{row.responsibilities && <p>{row.responsibilities}</p>}{row.organization_source === "verified_membership" && <span className="status-pill status-approved">Verified organization link</span>}</div>)}</div>}
             </article>
 
             <article className="professional-timeline-card">
@@ -240,6 +240,12 @@ export default async function ProfessionalDetailPage({ params }: { params: Promi
               {education.length === 0 ? <p>No public education records.</p> : <div className="public-timeline-list">{education.map((row) => <div key={row.id}><h3>{row.degree}</h3><p><b>{row.institution || "Institution not listed"}</b></p>{row.field_of_study && <p>{row.field_of_study}</p>}<p>{formatDate(row.start_date)}{row.start_date ? " – " : ""}{row.is_current ? "Present" : formatDate(row.end_date)}</p></div>)}</div>}
             </article>
 
+            <article className="professional-timeline-card">
+              <span className="section-kicker">ABOUT</span>
+              <h2>Professional summary</h2>
+              <p>{profile.public_summary || profile.headline || "No public professional summary has been added yet."}</p>
+            </article>
+
             <article className="professional-timeline-card">
               <span className="section-kicker">{profile.is_sample ? "EXAMPLE CREDENTIALS" : "VERIFIED CREDENTIALS"}</span>
               <h2>Licences and credentials</h2>
```

### app/professionals/page.tsx

```diff
@@ -1,9 +1,8 @@
 import VetVerificationBadges from "../components/VetVerificationBadges";
-import styles from "../vets/[id]/vet-profile.module.css";
-import { uniqueCities, matchesCity } from "@/lib/city-normalization";
+import styles from "./professionals.module.css";
+import { canonicalCity, uniqueCities, matchesCity } from "@/lib/city-normalization";
 import type { Metadata } from "next";
 import Link from "next/link";
-import "../components/people-directory.css";
 import SiteHeader from "../components/SiteHeader";
 import SiteFooter from "../components/SiteFooter";
 import ProfilePhoto from "../components/ProfilePhoto";
@@ -26,4 +25,113 @@ async function loadProfessionals(): Promise<PublicProfessional[]> {
   return [...new Map(rows.filter(row=>row.profile_verified && !row.is_sample).map(row=>[row.slug,row])).values()];
 }
 
-export default async function ProfessionalsPage({searchParams}:{searchParams:Promise<{q?:string;type?:string;city?:string}>}){const params=await searchParams;const professionals=await loadProfessionals();const q=(params.q??"").toLowerCase();const visible=professionals.filter(p=>{const text=`${p.full_name} ${p.professional_type} ${p.headline??""} ${p.current_position??""} ${p.organization_name??""} ${p.city??""} ${p.skills.join(" ")}`.toLowerCase();return(!q||text.includes(q))&&(!params.type||params.type==="All professional types"||p.professional_type.toLowerCase().includes(params.type.toLowerCase())||`${p.headline??""} ${p.skills.join(" ")}`.toLowerCase().includes(params.type.toLowerCase()))&&(!params.city||params.city==="All cities"||matchesCity(p.city,params.city))});const types=[...new Set(professionals.map(x=>x.professional_type))];const cities=uniqueCities(professionals.map(x=>x.city));const showingSamples=professionals.some(x=>x.is_sample);return <main><SiteHeader/><div className="shell"><Link className="button button-secondary" href="/demo">View demonstration profiles</Link></div><section className="page-hero"><div className="shell"><span className="section-kicker">ANIMAL HEALTH & INDUSTRY PROFESSIONALS</span><h1>Specialists across the wider animal-health sector.</h1><p>Nutritionists, researchers, laboratory teams, academics, farm managers, regulatory professionals and other specialists are listed separately from the veterinarian directory.</p><div className="hero-actions"><Link className="button button-primary" href="/register?role=professional#registration">Create professional profile</Link></div></div></section><section className="section compact-section"><div className="shell"><div className="directory-top"><div><b>{visible.length} professional profiles</b><span>{showingSamples?"Demo mode because the backend is not configured":"Live VetConnect-reviewed directory"}</span></div><form className="market-search" method="get"><input aria-label="Search professionals" name="q" defaultValue={params.q??""} placeholder="Name, role, sector or skill"/><select aria-label="Professional type" name="type" defaultValue={params.type??"All professional types"}><option>All professional types</option>{types.map(x=><option key={x}>{x}</option>)}</select><select aria-label="City" name="city" defaultValue={params.city??"All cities"}><option>All cities</option>{cities.map(x=><option key={x}>{x}</option>)}</select><button className="button button-primary" type="submit">Search</button></form></div>{visible.length===0?<div className="empty-state"><h2>No verified professional matches these filters.</h2><Link href="/professionals">Clear search</Link></div>:<div className="company-grid vc-people-grid">{visible.map(p=><article key={p.slug}><div className={styles.cardIdentity}><Link className={"company-mark profile-photo-frame " + styles.cardPhoto} href={"/professionals/" + p.slug} aria-label={"View profile for " + p.full_name}><ProfilePhoto imageUrl={p.image_url} name={p.full_name} fallback={initials(p.full_name)}/></Link><div><h3>{p.full_name}<VetVerificationBadges profileVerified={p.profile_verified} sample={p.is_sample}/></h3><p className="vc-person-headline">{p.headline||p.current_position||p.professional_type}</p><p>{p.professional_type} • {p.city ? <Link className={styles.cityLink} href={"/professionals?" + new URLSearchParams({ city: p.city })}>{p.city}</Link> : p.province || "Location not listed"}{p.city && p.province && p.city !== p.province && ", " + p.province}</p></div></div>{p.public_summary&&<p className="vc-person-summary">{p.public_summary}</p>}<div className="profile-chips">{p.skills.slice(0,3).map(skill=><span key={skill}>{skill}</span>)}</div>{p.years_experience > 0 && <p>{p.years_experience} {p.years_experience === 1 ? "year" : "years"} of experience</p>}<Link className="button button-primary button-full" href={`/professionals/${p.slug}`}>View profile</Link></article>)}</div>}</div></section><section className="section section-soft"><div className="shell two-col"><div><span className="section-kicker">CLEAR PROFESSIONAL IDENTITY</span><h2>Veterinarian status is never assumed.</h2><p>Account-backed and staff-assisted professional records use the same public directory rules.</p></div><div className="spec-list"><div><b>Career-ready profiles</b><span>Skills, experience and education support future job workflows.</span></div><div><b>Assisted entry</b><span>VetConnect staff can create a profile for a professional who has not created a login account.</span></div><div><b>Privacy controls</b><span>Public summaries remain separate from private evidence and CV files.</span></div></div></div></section><SiteFooter/></main>}
+async function loadDegrees(professionals: PublicProfessional[]) {
+  const ids = [...new Set(professionals.flatMap(profile => profile.user_id ? [profile.user_id] : []))];
+  const degrees = new Map<string, string>();
+  if (!ids.length) return degrees;
+  const supabase = await createClient();
+  const batches = Array.from({ length: Math.ceil(ids.length / 100) }, (_, index) => ids.slice(index * 100, (index + 1) * 100));
+  const results = await Promise.all(batches.map(batch => supabase.from("professional_education")
+    .select("professional_user_id,degree")
+    .eq("visibility", "public")
+    .in("professional_user_id", batch)
+    .order("is_current", { ascending: false })
+    .order("start_date", { ascending: false, nullsFirst: false })
+    .order("id")));
+  for (const { data } of results) {
+    for (const entry of data ?? []) {
+      if (entry.degree?.trim() && !degrees.has(entry.professional_user_id)) {
+        degrees.set(entry.professional_user_id, entry.degree.trim());
+      }
+    }
+  }
+  return degrees;
+}
+
+export default async function ProfessionalsPage({
+  searchParams,
+}: {
+  searchParams: Promise<{ q?: string; type?: string; city?: string }>;
+}) {
+  const params = await searchParams;
+  const professionals = await loadProfessionals();
+  const query = params.q?.trim().toLowerCase() ?? "";
+  const visible = professionals.filter(profile => {
+    const type = params.type?.toLowerCase();
+    const keywords = [profile.full_name, profile.professional_type, profile.headline,
+      profile.current_position, profile.organization_name, profile.city, ...profile.skills].join(" ").toLowerCase();
+    const specialties = [profile.professional_type, profile.headline, ...profile.skills].join(" ").toLowerCase();
+    return (!query || keywords.includes(query))
+      && (!type || type === "all professional types" || specialties.includes(type))
+      && matchesCity(profile.city, params.city);
+  });
+  const degrees = await loadDegrees(visible);
+  const types = [...new Set(professionals.map(profile => profile.professional_type))].sort();
+  const cities = uniqueCities(professionals.map(profile => profile.city));
+  const selectedCity = cities.find(city => params.city && matchesCity(city, params.city)) ?? "";
+  const selectedType = types.find(type => type.toLowerCase() === params.type?.toLowerCase()) ?? "";
+
+  return <main>
+    <SiteHeader />
+    <section className="page-hero"><div className="shell">
+      <span className="section-kicker">PROFESSIONAL DIRECTORY</span>
+      <h1>Find animal-health professionals</h1>
+      <p>Find veterinarians, nutritionists, researchers and other professionals by experience, role or city.</p>
+      <div className="hero-actions">
+        <Link className="button button-primary" href="/register?role=professional#registration">Create professional profile</Link>
+        <Link className="button button-secondary" href="/vets">Find a veterinarian</Link>
+        <Link className="button button-secondary" href="/demo">View demo profiles</Link>
+      </div>
+    </div></section>
+    <section className="section compact-section"><div className="shell">
+      <form className={styles.search} method="get" aria-label="Filter professional profiles">
+        <label>Search<input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Name, role or skill" /></label>
+        <label>Professional type<select name="type" defaultValue={selectedType}>
+          <option value="">All types</option>{types.map(type => <option key={type}>{type}</option>)}
+        </select></label>
+        <label>City<select name="city" defaultValue={selectedCity}>
+          <option value="">All cities</option>{cities.map(city => <option key={city}>{city}</option>)}
+        </select></label>
+        <button className="button button-primary" type="submit">Search</button>
+      </form>
+      <div className={styles.results}>
+        <h2>{visible.length} {visible.length === 1 ? "professional profile" : "professional profiles"}</h2>
+        {(params.q || selectedCity || selectedType) && <Link href="/professionals">Clear filters</Link>}
+      </div>
+      {visible.length === 0 ? <div className="empty-state">
+        <h3>No profiles match your search</h3><Link href="/professionals">Browse all professionals</Link>
+      </div> : <div className={styles.grid}>
+        {visible.map(profile => {
+          const href = "/professionals/" + profile.slug;
+          const city = canonicalCity(profile.city);
+          const location = city || profile.tehsil || profile.district || profile.province;
+          const degree = profile.user_id ? degrees.get(profile.user_id) : undefined;
+          const role = profile.current_position || profile.headline || profile.professional_type;
+          return <article key={profile.slug} className={styles.card}>
+            <div className={styles.identity}>
+              <Link href={href} className={styles.photo} aria-label={"View profile for " + profile.full_name}>
+                <ProfilePhoto imageUrl={profile.image_url} name={profile.full_name} fallback={initials(profile.full_name)} />
+              </Link>
+              <div className={styles.identityText}>
+                <h3><Link href={href}>{profile.full_name}</Link><VetVerificationBadges profileVerified={profile.profile_verified} /></h3>
+                {profile.years_experience > 0 && <p className={styles.experience}>{profile.years_experience} {profile.years_experience === 1 ? "year" : "years"} of experience</p>}
+                {location && <p className={styles.location}>
+                  {city ? <Link href={"/professionals?" + new URLSearchParams({ city })}>{city}</Link> : location}
+                  {city && profile.province && profile.province !== city && <>, {profile.province}</>}
+                </p>}
+                {degree && <p className={styles.degree}>{degree}</p>}
+              </div>
+            </div>
+            <p className={styles.role}>{role}</p>
+            {profile.public_summary && <p className={styles.summary}>{profile.public_summary}</p>}
+            {profile.skills.length > 0 && <ul className={styles.skills} aria-label="Skills">
+              {[...new Set(profile.skills)].slice(0, 2).map(skill => <li key={skill}>{skill}</li>)}
+            </ul>}
+            <Link className={"button button-secondary " + styles.profileLink} href={href}>View profile</Link>
+          </article>;
+        })}
+      </div>}
+    </div></section>
+    <SiteFooter />
+  </main>;
+}
```

### app/professionals/professionals.module.css

```diff
@@ -0,0 +1,33 @@
+.search{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) auto;gap:.75rem;align-items:end;padding:1rem;border:1px solid #dae3ee;border-radius:14px;background:white}
+.search label{display:grid;gap:.4rem;min-width:0;font-size:.85rem;font-weight:700;color:#162e55}
+.search input,.search select{box-sizing:border-box;width:100%;min-width:0;min-height:44px;padding:.55rem .7rem;border:1px solid #b8c7d8;border-radius:8px;background:white;color:#162e55;font-size:1rem}
+.results{display:flex;flex-wrap:wrap;gap:.5rem 1rem;justify-content:space-between;align-items:baseline;margin:1.25rem 0 .75rem}
+.results h2{font-size:1.1rem;margin:0}
+.results a,.location a{text-decoration:underline;text-underline-offset:.17em;color:#164a80}
+.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:1rem;align-items:start}
+.card{display:grid;align-content:start;gap:.6rem;min-width:0;background:#fff;border:1px solid #dce4ed;border-radius:14px;padding:1rem;color:#152b4f;overflow-wrap:anywhere;line-height:1.5}
+.card :is(h3,p,ul){margin:0}
+.card h3{font-size:1.05rem;line-height:1.35}
+.identity{display:grid;grid-template-columns:52px minmax(0,1fr);align-items:start;gap:.75rem}
+.identityText{display:grid;gap:.25rem;min-width:0}
+.photo,.detailPhoto{display:grid;place-items:center;overflow:hidden;background:#142d58;color:#fff;border-radius:10px;font-weight:800}
+.photo{width:52px;height:52px}
+.photo img,.detailPhoto img{width:100%;height:100%;object-fit:cover}
+.experience{color:#174c81;font-size:.9rem;font-weight:750}
+.degree,.location{font-size:.85rem;color:#4a5e77}
+.role{font-weight:650;font-size:.92rem}
+.summary,.skills li,.degree,.role{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden}
+.summary{-webkit-line-clamp:3;color:#405672;font-size:.88rem}
+.degree,.role{-webkit-line-clamp:2}
+.skills{display:flex;flex-wrap:wrap;gap:.35rem;padding:0;list-style:none}
+.skills li{padding:.2rem .45rem;border-radius:5px;background:#eef3f9;color:#344e71;font-size:.78rem;-webkit-line-clamp:2}
+.profileLink{justify-self:start;min-height:44px}
+.detailHero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:clamp(.8rem,3vw,1.8rem);align-items:start}
+.detailPhoto{width:clamp(56px,11vw,115px);aspect-ratio:1}
+.detailHero h1{overflow-wrap:anywhere;font-size:clamp(1.7rem,5vw,3.4rem);line-height:1.12;margin:.35rem 0 .6rem}
+.detailHero p{margin:.35rem 0}
+.detailContent{overflow-wrap:anywhere;line-height:1.6}
+@media(max-width:760px){.search{grid-template-columns:1fr 1fr}.search label:first-child,.search button{grid-column:1/-1}}
+@media(max-width:360px){.search{grid-template-columns:1fr}}
+
+.identityText .location,.detailHero .location{line-height:1.45;margin:0}
```

## PR #185: Fix registration completion form crashing before upload

Head: 7231380dfe98db4c2b6a4b1b1ceed40a726fe49d
Branch: fix/registration-complete-browser-client
Link: https://github.com/newsandviewsmarketing-blip/nextjs-boilerplate/pull/185
CI: [{"name":"VetConnect CI","status":"completed","conclusion":"success"},{"name":"Clinical add-on QA","status":"completed","conclusion":"success"}]

Owner reported the live mobile `Registration could not be opened` boundary. Signed-out production correctly reaches login and runtime logs did not identify the signed-in failure. In this narrow frontend fix, use directly inlined public browser config for Supabase rather than shared `node:process` config, and instantiate the browser client only inside the caught upload operation. No registration, credentials, evidence requirements, or storage permissions change.

Release gates: CI and Preview; authenticated synthetic existing-account customer and professional load the route; use synthetic evidence only, confirm successful upload and persistence after refresh, then submit for review without touching production records. Keep the signed-in incident open until retested.

### app/register/complete/RegistrationEvidenceForm.tsx

```diff
@@ -9,7 +9,6 @@ type SavedEvidence = { document_type: string; original_filename: string; verific
 const safeName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "evidence";
 
 export default function RegistrationEvidenceForm({ requirements, saved }: { requirements: EvidenceRequirement[]; saved: SavedEvidence[] }) {
-  const client = createClient();
   const initial = saved.reduce<Record<string,string>>((result, x) => {
     if (["draft","rejected"].includes(x.verification_status) && !result[x.document_type]) result[x.document_type] = x.original_filename;
     return result;
@@ -18,6 +17,8 @@ export default function RegistrationEvidenceForm({ requirements, saved }: { requ
   const [busy, setBusy] = useState("");
   const [error, setError] = useState("");
   const uploadInFlight = useRef(false);
+  const requiredCount = requirements.length;
+  const savedCount = requirements.filter(item => Boolean(files[item.type])).length;
 
   async function upload(type: string, file: File | undefined) {
     if (!file || uploadInFlight.current) return;
@@ -30,6 +31,8 @@ export default function RegistrationEvidenceForm({ requirements, saved }: { requ
     uploadInFlight.current = true;
     setBusy(type);setError("");
     try {
+      // A browser configuration failure should not crash the whole registration page.
+      const client = createClient();
       const {data:auth,error:authError} = await client.auth.getUser();
       if (authError || !auth.user) throw new Error("Sign in again to continue your saved registration.");
       const path = auth.user.id + "/" + crypto.randomUUID() + "-" + safeName(file.name);
@@ -45,18 +48,19 @@ export default function RegistrationEvidenceForm({ requirements, saved }: { requ
 
   return <form action={completeRegistrationAction}>
     <FormMessage error={error}/>
+    <p className="form-help" role="status" aria-live="polite">{savedCount} of {requiredCount} required files saved. {savedCount === requiredCount ? "Ready for review submission." : "Complete the remaining uploads before submitting."}</p>
     <div className="form-grid">
       {requirements.map(item=><div key={item.type}>
         <label htmlFor={item.type}>{item.label} *</label>
         <input id={item.type} type="file" disabled={Boolean(busy)}
           accept={item.imageOnly?".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp":".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"}
           onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void upload(item.type,file);}}/>
-        <small>{busy===item.type?"Uploading and saving securely…":files[item.type]?"Saved: "+files[item.type]:"Choose a file to save it to your private draft."}</small>
+        <small aria-live="polite">{busy===item.type?"Uploading and saving securely…":files[item.type]?"Saved: "+files[item.type]:"Choose a file to save it to your private draft. You can return with the same account."}</small>
       </div>)}
     </div>
     <p className="form-help">Only category-specific evidence is collected. Each file remains private, and identity documents are not required. Your documents are not attached to email notifications.</p>
     <button className="button button-primary button-full" type="submit"
-      disabled={Boolean(busy)||requirements.some(x=>!files[x.type])}>
+      disabled={Boolean(busy)||savedCount!==requiredCount}>
       {busy?"Saving securely…":"Submit for administrator review"}
     </button>
   </form>;
```

### app/register/complete/page.tsx

```diff
@@ -40,9 +40,9 @@ export default async function CompleteRegistrationPage({
         <div className="shell">
           <div className="backend-form-card vc-register-specific">
             <div className="section-heading">
-              <span className="section-kicker">IDENTITY AND CREDENTIAL CHECK</span>
-              <h1>Complete your registration</h1>
-              <p>{role === "company" ? "Your company registration is saved as a private application. Complete the required business evidence below. Your management workspace becomes available after approval and company membership activation." : "Upload the documents required for your selected category. Files are saved privately as you upload them. Nothing becomes public until an administrator approves your application."}</p>
+              <span className="section-kicker">{role === "user" ? "CUSTOMER ACCOUNT SETUP" : "IDENTITY AND CREDENTIAL CHECK"}</span>
+              <h1>{role === "user" ? "Complete your customer account" : "Complete your registration"}</h1>
+              <p>{role === "company" ? "Your company registration is saved as a private application. Complete the required business evidence below. Your management workspace becomes available after approval and company membership activation." : role === "user" ? "Complete the remaining requirements for your existing customer account. Your uploads are saved privately, and you can return using the same email." : "Upload the documents required for your selected category. Files are saved privately as you upload them. Nothing becomes public until an administrator approves your application."}</p>
             </div>
             <FormMessage error={!registrationReady ? "Registration completion is temporarily unavailable. Please contact VetConnect support, then sign in with the same email to continue. Do not upload identity documents until this step is available." : params.error} />
             {registrationReady && ["veterinarian", "candidate", "professional"].includes(role) && <form action={saveRegistrationProfileDraftAction} className="backend-form-card">
@@ -57,7 +57,7 @@ export default async function CompleteRegistrationPage({
               <button type="submit" className="button button-primary">Save professional draft</button>
             </form>}
             {registrationReady && <RegistrationEvidenceForm requirements={requirements} saved={existing.data ?? []} />}
-            <p className="form-help">Your submitted qualifications and business credentials are kept private for category verification. Do not submit another person’s documents.</p>
+            <p className="form-help">{role === "user" ? "Your registration evidence is kept private. Do not submit another person’s documents." : "Your submitted qualifications and business credentials are kept private for category verification. Do not submit another person’s documents."}</p>
             {["candidate","professional","veterinarian"].includes(role)&&<p><a className="button button-primary" href="/career">Continue with your private CV and job interests</a></p>}
             <LinkBack />
           </div>
```

### lib/supabase/client.ts

```diff
@@ -1,7 +1,16 @@
 import { createBrowserClient } from "@supabase/ssr";
-import { requireSupabaseConfig } from "./config";
 
 export function createClient() {
-  const { url, publishableKey } = requireSupabaseConfig();
+  // Next.js embeds direct NEXT_PUBLIC_* references in the browser bundle.
+  // Do not import the server config, which reads node:process.
+  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
+  const publishableKey =
+    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
+    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
+
+  if (!url || !publishableKey) {
+    throw new Error("The secure upload service is temporarily unavailable. Please try again later with the same account.");
+  }
+
   return createBrowserClient(url, publishableKey);
 }
```

## PR #186: Complete the Customer / Animal Owner profile draft

Head: 8834fb579c4d1d9c59c35189314325f805b72c82
Branch: fix/customer-registration-profile-draft
Link: https://github.com/newsandviewsmarketing-blip/nextjs-boilerplate/pull/186
CI: [{"name":"VetConnect CI","status":"completed","conclusion":"success"},{"name":"Clinical add-on QA","status":"completed","conclusion":"success"}]

Adds dairy and fisheries/aquaculture customer types and species suggestions while preserving free text and saved legacy categories. Existing signed-in customers can review and save their private customer profile from registration completion using existing persistence.

Validate with an existing synthetic customer after the registration render fix (#185): verify OTP, edit the saved profile, refresh, upload profile evidence, and submit for review. This change covers customer profile capture; the animal, appointment and notification integrations still need signed-in verification.

### app/register/RegistrationDetails.tsx

```diff
@@ -277,8 +277,42 @@ export default function RegistrationDetails({ role, clinic = false }: { role: st
     <div><label htmlFor="lab-tests">Tests / services offered *</label><input id="lab-tests" name="tests_offered" maxLength={250} required /></div>
     <div><label htmlFor="lab-location">Laboratory street address *</label><input id="lab-location" name="lab_location" maxLength={250} required /></div>
   </>;
+  return <CustomerRegistrationFields />;
+}
+
+const customerInterests: Record<string, string[]> = {
+  "Pet Owner": ["Dogs", "Cats", "Rabbits", "Pet birds"],
+  "Farmer / Livestock Owner": ["Cattle", "Buffalo", "Goats", "Sheep", "Camels", "Equines"],
+  "Dairy Farmer": ["Dairy cattle", "Dairy buffalo", "Dairy goats"],
+  "Poultry Farmer": ["Broilers", "Layers", "Breeders", "Backyard poultry"],
+  "Fisheries / Aquaculture Producer": ["Freshwater fish", "Marine fish", "Shrimp", "Hatchery"],
+  "Shopkeeper / Retailer": [],
+  "Other Animal Owner": [],
+};
+
+export function CustomerRegistrationFields({ savedType = "", savedInterest = "" }: {
+  savedType?: string;
+  savedInterest?: string;
+}) {
+  const [customerType, setCustomerType] = useState(savedType);
+  const options = Object.keys(customerInterests);
   return <>
-    <div><label htmlFor="customer-type">Customer profile *</label><select id="customer-type" name="customer_type" required><option>Pet Owner</option><option>Farmer / Livestock Owner</option><option>Poultry Farmer</option><option>Shopkeeper / Retailer</option><option>Other Animal Owner</option></select></div>
-    <div><label htmlFor="animal-interest">Animal species / service interests</label><input name="animal_interest" id="animal-interest" maxLength={180} /></div>
+    <div>
+      <label htmlFor="customer-type">Customer profile *</label>
+      <select id="customer-type" name="customer_type" required
+        value={customerType} onChange={event => setCustomerType(event.target.value)}>
+        <option value="" disabled>Select your customer profile</option>
+        {savedType && !options.includes(savedType) && <option>{savedType}</option>}
+        {options.map(option => <option key={option}>{option}</option>)}
+      </select>
+    </div>
+    <div>
+      <label htmlFor="animal-interest">Animal species / service interests</label>
+      <input name="animal_interest" id="animal-interest" list="customer-animal-interests"
+        defaultValue={savedInterest} maxLength={180} />
+      <datalist id="customer-animal-interests">
+        {(options.includes(customerType) ? customerInterests[customerType] : []).map(option => <option key={option} value={option} />)}
+      </datalist>
+    </div>
   </>;
 }
```

### app/register/complete/actions.ts

```diff
@@ -97,3 +97,24 @@ export async function saveRegistrationProfileDraftAction(formData: FormData) {
   revalidatePath("/register/complete");
   redirect("/register/complete?message=Professional%20draft%20saved.");
 }
+
+export async function saveCustomerRegistrationDraftAction(formData: FormData) {
+  const { supabase, user, role, metadata } = await currentRegistration();
+  if (role !== "user") redirect("/register/complete");
+
+  const customerType = String(formData.get("customer_type") ?? "").trim();
+  const animalInterest = String(formData.get("animal_interest") ?? "").trim();
+  if (!customerType || [customerType, animalInterest].some(value => value.length > 180 || /[<>\u0000-\u001f]/.test(value))) {
+    redirect("/register/complete?error=" + encodeURIComponent("Please check your customer type and animal interests."));
+  }
+
+  const issue = await persistRegisteredCategoryDetails(supabase, user.id, {
+    ...metadata,
+    customer_type: customerType,
+    animal_interest: animalInterest,
+  }, { replaceSavedDetails: true });
+  if (issue) redirect("/register/complete?error=" + encodeURIComponent(issue));
+
+  revalidatePath("/register/complete");
+  redirect("/register/complete?message=" + encodeURIComponent("Customer profile draft saved."));
+}
```

### app/register/complete/page.tsx

```diff
@@ -1,7 +1,8 @@
 import { registrationDraftMetadata } from "@/lib/registration-persistence";
 import { signOutAction } from "../../auth/actions";
-import { saveRegistrationProfileDraftAction } from "./actions";
+import { saveCustomerRegistrationDraftAction, saveRegistrationProfileDraftAction } from "./actions";
 import { redirect } from "next/navigation";
+import { CustomerRegistrationFields } from "../RegistrationDetails";
 import SiteHeader from "../../components/SiteHeader";
 import SiteFooter from "../../components/SiteFooter";
 import FormMessage from "../../components/FormMessage";
@@ -56,6 +57,17 @@ export default async function CompleteRegistrationPage({
               </div>
               <button type="submit" className="button button-primary">Save professional draft</button>
             </form>}
+            {registrationReady && role === "user" && <form action={saveCustomerRegistrationDraftAction} className="backend-form-card">
+              <h2>Customer profile</h2>
+              {params.message && <p role="status">{params.message}</p>}
+              <div className="form-grid">
+                <CustomerRegistrationFields
+                  savedType={String(savedMetadata.customer_type ?? "")}
+                  savedInterest={String(savedMetadata.animal_interest ?? "")}
+                />
+              </div>
+              <button type="submit" className="button button-secondary">Save customer profile</button>
+            </form>}
             {registrationReady && <RegistrationEvidenceForm requirements={requirements} saved={existing.data ?? []} />}
             <p className="form-help">Your submitted qualifications and business credentials are kept private for category verification. Do not submit another person’s documents.</p>
             {["candidate","professional","veterinarian"].includes(role)&&<p><a className="button button-primary" href="/career">Continue with your private CV and job interests</a></p>}
```

## PR #187: Test registration recovery and customer profile together

Head: ed8e97500107a4c56eacf7e8a78e8c8b69a6fde6
Branch: qa/customer-registration-combined
Link: https://github.com/newsandviewsmarketing-blip/nextjs-boilerplate/pull/187
CI: [{"name":"Clinical add-on QA","status":"completed","conclusion":"success"},{"name":"VetConnect CI","status":"completed","conclusion":"success"}]

Combined review build of #185 and #186, leaving the original drafts unchanged. Contains the registration page fallback and browser client fix, plus existing-account customer profile edit and save. No live rollout, schema migration, role switching, or booking behavior changes.

Accept only after the exact Preview is confirmed to use isolated staging: existing synthetic customer authenticates via OTP, opens completion page, edits and saves details, refreshes to verify persistence, adds fictional profile photo, and submits once for review. Repeat page access as an existing professional and with an already pending registration. Do not use production accounts or documents.

### app/auth/actions.ts

```diff
@@ -9,9 +9,20 @@ import { createClient } from "@/lib/supabase/server";
 import { isSupabaseConfigured } from "@/lib/supabase/config";
 import { isAllowedSelfRegistrationRole } from "@/lib/auth";
 import { profileNameProblem } from "@/lib/profile-name";
+import { authEmailCallback, otpEmailError } from "@/lib/auth-email-flow";
 import {registrationExtraFields} from "@/lib/registration-categories";
 import { persistRegisteredCategoryDetails } from "@/lib/registration-persistence";
 
+async function getEmailCallback() {
+  const requestHeaders = await headers();
+  return authEmailCallback(requestHeaders.get("origin"), {
+    isPreview: process.env.VERCEL_ENV === "preview",
+    deploymentUrl: process.env.VERCEL_URL,
+    branchUrl: process.env.VERCEL_BRANCH_URL,
+    productionUrl: process.env.NEXT_PUBLIC_SITE_URL,
+  });
+}
+
 function value(formData: FormData, name: string) {
   return String(formData.get(name) ?? "").trim();
 }
@@ -173,6 +184,7 @@ export async function requestLoginOtpAction(
     await supabase.auth.signInWithOtp({
       email,
       options: {
+        emailRedirectTo: await getEmailCallback(),
         shouldCreateUser: false,
       },
     });
@@ -182,7 +194,7 @@ export async function requestLoginOtpAction(
       withMessage(
         "/login",
         "error",
-        error.message,
+        otpEmailError(error),
       ),
     );
   }
@@ -193,7 +205,7 @@ export async function requestLoginOtpAction(
     )}&next=${encodeURIComponent(
       next,
     )}&message=${encodeURIComponent(
-      "A six-digit verification code has been sent to your email.",
+      "Check your email for a sign-in link or verification code.",
     )}`,
   );
 }
@@ -304,6 +316,7 @@ export async function requestRegistrationOtpAction(
     await supabase.auth.signInWithOtp({
       email,
       options: {
+        emailRedirectTo: await getEmailCallback(),
         shouldCreateUser: true,
         data: {
           full_name: fullName,
@@ -328,7 +341,7 @@ export async function requestRegistrationOtpAction(
       withMessage(
         registrationPath,
         "error",
-        error.message,
+        otpEmailError(error),
       ),
     );
   }
@@ -340,8 +353,8 @@ export async function requestRegistrationOtpAction(
       registrationNext,
     )}&message=${encodeURIComponent(
       isClinicRegistration
-        ? "Your clinic registration verification code has been sent by email."
-        : "Your VetConnect verification code has been sent by email.",
+        ? "Check your email for a clinic registration confirmation link or code."
+        : "Check your email for a VetConnect confirmation link or code.",
     )}`,
   );
 }
@@ -389,6 +402,7 @@ export async function resendEmailOtpAction(
     await supabase.auth.signInWithOtp({
       email,
       options: {
+        emailRedirectTo: await getEmailCallback(),
         shouldCreateUser:
           mode === "register",
       },
@@ -401,7 +415,7 @@ export async function resendEmailOtpAction(
       )}&next=${encodeURIComponent(
         next,
       )}&error=${encodeURIComponent(
-        error.message,
+        otpEmailError(error),
       )}`,
     );
   }
@@ -412,7 +426,7 @@ export async function resendEmailOtpAction(
     )}&next=${encodeURIComponent(
       next,
     )}&message=${encodeURIComponent(
-      "A new verification code has been sent.",
+      "Check your email for the latest verification link or code.",
     )}`,
   );
 }
```

### app/auth/confirm/route.ts

```diff
@@ -34,11 +34,20 @@ export async function GET(request: NextRequest) {
     url.searchParams.get("next") ??
     "/dashboard";
 
-  const next =
-    requestedNext.startsWith("/") &&
-    !requestedNext.startsWith("//")
-      ? requestedNext
-      : "/dashboard";
+  // Resolve and verify the destination before creating an authenticated redirect.
+  // Backslashes and URL parser normalization must not allow an external origin.
+  let next = "/dashboard";
+  if (requestedNext.startsWith("/") && !requestedNext.startsWith("//") &&
+      !requestedNext.includes("\\")) {
+    try {
+      const destination = new URL(requestedNext, url.origin);
+      if (destination.origin === url.origin) {
+        next = destination.pathname + destination.search + destination.hash;
+      }
+    } catch {
+      // Invalid destinations fall back to the account dashboard.
+    }
+  }
 
   if (!isSupabaseConfigured()) {
     return loginRedirect(
```

### app/dashboard/appointments/actions.ts

```diff
@@ -11,10 +11,12 @@ export async function manageVeterinarianAppointment(formData: FormData) {
   if (identity.profile?.account_status !== "active") redirect("/dashboard");
   const appointmentId = String(formData.get("appointment_id") ?? "").trim();
   const action = String(formData.get("action") ?? "");
+  const customerView = formData.get("view") === "customer";
+  const returnTo = customerView ? "/dashboard/appointments?view=customer&" : "/dashboard/appointments?";
   const newDate=String(formData.get("starts_on")??"").trim();
   const newTime=String(formData.get("starts_at")??"").trim();
-  if (!/^[0-9a-f-]{36}$/i.test(appointmentId) || !["confirm", "decline", "cancel", "complete", "reschedule"].includes(action)) {
-    redirect("/dashboard/appointments?error=Invalid%20appointment%20action");
+  if ((customerView && action !== "cancel") || !/^[0-9a-f-]{36}$/i.test(appointmentId) || !["confirm", "decline", "cancel", "complete", "reschedule"].includes(action)) {
+    redirect(returnTo + "error=request");
   }
   const db = await createClient();
   if(action==="reschedule"&&(!/^\d{4}-\d{2}-\d{2}$/.test(newDate)||!/^\d{2}:\d{2}$/.test(newTime)))redirect("/dashboard/appointments?error=request");
@@ -23,9 +25,9 @@ export async function manageVeterinarianAppointment(formData: FormData) {
   const { error } = await db.rpc(rpc,args);
   if (error) {
     const code=error.code==="P0001"?"request":"system";
-    redirect(`/dashboard/appointments?error=${code}`);
+    redirect(returnTo + "error=" + code);
   }
   revalidatePath("/dashboard/appointments");
   revalidatePath("/dashboard");
-  redirect("/dashboard/appointments?saved=1");
+  redirect(returnTo + "saved=1");
 }
```

### app/dashboard/appointments/page.tsx

```diff
@@ -19,18 +19,24 @@ function plusDays(value:string,days:number){const date=new Date(`${value}T00:00:
 function mondayOf(value:string){const date=new Date(`${value}T00:00:00Z`);date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));return date.toISOString().slice(0,10)}
 function localMidnight(value:string){return new Date(`${value}T00:00:00+05:00`).toISOString()}
 
-export default async function VeterinarianAppointmentsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string;week?:string }> }) {
+export default async function VeterinarianAppointmentsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string;week?:string;view?:string }> }) {
   const identity = await getCurrentIdentity();
   if (!identity) redirect("/login?next=/dashboard/appointments");
   if (identity.profile?.account_status !== "active") redirect("/dashboard");
   const db = await createClient();
   const params = await searchParams;
+  const customerView = params.view === "customer";
+  const calendarHref = (week: string) => `/dashboard/appointments?week=${week}${customerView ? "&view=customer" : ""}`;
   const selectedWeek=mondayOf(params.week&&/^\d{4}-\d{2}-\d{2}$/.test(params.week)?params.week:pktDate(new Date()));
   const weekAfter=plusDays(selectedWeek,7);
   const fields="id,requester_id,veterinarian_user_id,clinic_request_id,clinic_id,starts_at,ends_at,status,booking_mode,fee_pkr,duration_minutes,contact_name,contact_email,contact_phone,animal_species,reason";
+  const appointmentQuery = () => {
+    const query = db.from("vet_appointments").select(fields);
+    return customerView ? query.eq("requester_id", identity.userId) : query;
+  };
   const [{data,error},{data:weekData,error:weekError}]=await Promise.all([
-    db.from("vet_appointments").select(fields).order("starts_at",{ascending:false}).limit(100),
-    db.from("vet_appointments").select(fields).gte("starts_at",localMidnight(selectedWeek)).lt("starts_at",localMidnight(weekAfter)).order("starts_at").limit(300),
+    appointmentQuery().order("starts_at",{ascending:false}).limit(100),
+    appointmentQuery().gte("starts_at",localMidnight(selectedWeek)).lt("starts_at",localMidnight(weekAfter)).order("starts_at").limit(300),
   ]);
   const appointments = (data ?? []) as Appointment[];
   const appointmentIds=appointments.map((row)=>row.id);
@@ -42,13 +48,13 @@ export default async function VeterinarianAppointmentsPage({ searchParams }: { s
     if (typeof row.service_offer_snapshot?.name==="string") serviceNames.set(row.id,row.service_offer_snapshot.name);
   }
   const calendarAppointments=(weekData??[]) as Appointment[];
-  const incoming = appointments.filter(a => a.veterinarian_user_id === identity.userId && a.status === "requested");
+  const incoming = customerView ? [] : appointments.filter(a => a.veterinarian_user_id === identity.userId && a.status === "requested");
   const outgoing = appointments.filter(a => a.requester_id === identity.userId && a.status === "requested");
   const active = appointments.filter(a => a.status === "scheduled");
   const history = appointments.filter(a => !["scheduled", "requested"].includes(a.status));
   const days=Array.from({length:7},(_,offset)=>plusDays(selectedWeek,offset));
   const renderCard = (a: Appointment) => {
-    const isProvider = a.veterinarian_user_id === identity.userId;
+    const isProvider = !customerView && a.veterinarian_user_id === identity.userId;
     const isCustomer=a.requester_id===identity.userId;
     const isDirect=a.clinic_request_id===null;
     return <article className="backend-form-card" key={a.id}>
@@ -64,25 +70,25 @@ export default async function VeterinarianAppointmentsPage({ searchParams }: { s
           <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/><button className="button button-primary" name="action" value="confirm">Confirm</button></form>
           <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/><button className="button button-secondary" name="action" value="decline">Decline</button></form>
         </>}
-        {(a.status === "scheduled" || a.status === "requested" && isCustomer) && <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/><button className="button button-secondary" name="action" value="cancel">Cancel appointment</button></form>}
+        {(a.status === "scheduled" || a.status === "requested" && isCustomer) && <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/>{customerView && <input type="hidden" name="view" value="customer"/>}<button className="button button-secondary" name="action" value="cancel">Cancel appointment</button></form>}
         {isDirect&&a.status === "scheduled" && isProvider && <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/><button className="button button-secondary" name="action" value="complete">Mark completed</button></form>}
         {isDirect&&a.status === "scheduled" && isProvider && <form action={manageVeterinarianAppointment} className="va-reschedule-form"><input type="hidden" name="appointment_id" value={a.id}/><label>New date<input type="date" name="starts_on" required/></label><label>New time (PKT)<input type="time" name="starts_at" required/></label><button className="button button-secondary" name="action" value="reschedule">Reschedule</button><small>The system checks your schedule and other bookings before saving.</small></form>}
-        {a.clinic_id&&<Link href={`/dashboard/clinics/${a.clinic_id}?section=appointments`}>Open clinic workspace</Link>}
+        {!customerView&&a.clinic_id&&<Link href={`/dashboard/clinics/${a.clinic_id}?section=appointments`}>Open clinic workspace</Link>}
       </div>}
     </article>;
   };
   return <main className="section vet-appointment-workspace"><div className="shell">
-    <Link href="/dashboard">Back to workspace</Link><h1>Veterinarian appointments</h1>
-    <p>Independent appointment requests and bookings across online, home visit and farm visit services. All displayed times use Pakistan Standard Time.</p>
-    <div className="card-actions"><Link className="button button-secondary" href="/dashboard/consultation">Manage appointment hours</Link><Link className="button button-secondary" href="/dashboard/clinics">Clinic appointments</Link></div>
+    <Link href={customerView ? "/dashboard/customer" : "/dashboard"}>Back to workspace</Link><h1>{customerView ? "My appointments as a customer" : "Veterinarian appointments"}</h1>
+    <p>{customerView ? "Only requests you made as a customer are shown here. Times use Pakistan Standard Time." : "Independent appointment requests and bookings across online, home visit and farm visit services. All displayed times use Pakistan Standard Time."}</p>
+    {!customerView && <div className="card-actions"><Link className="button button-secondary" href="/dashboard/consultation">Manage appointment hours</Link><Link className="button button-secondary" href="/dashboard/clinics">Clinic appointments</Link></div>}
     {params.saved === "1" && <p role="status">Appointment updated.</p>}
     {params.error && <p role="alert">The appointment could not be updated. It may have changed, no longer fit your schedule, or you may not have permission to manage it.</p>}
     {error ? <section className="backend-form-card"><p role="alert">Appointments are temporarily unavailable. Please retry.</p></section> : <>
       <section className="va-calendar-section"><h2>Shared appointment calendar</h2><p>Only appointments visible to your account are shown. Times use Pakistan Standard Time.</p>
-        <nav className="va-calendar-nav" aria-label="Calendar week"><Link href={`/dashboard/appointments?week=${plusDays(selectedWeek,-7)}`}>Previous week</Link><strong>{selectedWeek} to {plusDays(selectedWeek,6)}</strong><Link href={`/dashboard/appointments?week=${weekAfter}`}>Next week</Link></nav>
+        <nav className="va-calendar-nav" aria-label="Calendar week"><Link href={calendarHref(plusDays(selectedWeek,-7))}>Previous week</Link><strong>{selectedWeek} to {plusDays(selectedWeek,6)}</strong><Link href={calendarHref(weekAfter)}>Next week</Link></nav>
         {weekError?<p role="alert">Calendar is temporarily unavailable.</p>:<div className="va-calendar-grid">{days.map(day=>{const items=calendarAppointments.filter(a=>pktDate(new Date(a.starts_at))===day);return <section className="va-calendar-day" key={day}><h3>{new Date(`${day}T12:00:00+05:00`).toLocaleDateString("en-PK",{weekday:"short",day:"numeric",month:"short",timeZone:"Asia/Karachi"})}</h3>{items.length?items.map(a=><div className="va-calendar-event" key={a.id}><strong>{new Date(a.starts_at).toLocaleTimeString("en-PK",{timeZone:"Asia/Karachi",hour:"2-digit",minute:"2-digit",hourCycle:"h23"})}</strong><span>{a.clinic_id?"Clinic visit":a.booking_mode.replaceAll("_"," ")}</span><span className={`va-event-status va-${a.status}`}>{a.status}</span></div>):<p className="va-calendar-empty">No appointments</p>}</section>})}</div>}
       </section>
-      <section><h2>Incoming requests{incoming.length ? ` (${incoming.length})` : ""}</h2>{incoming.length ? <div className="feature-columns">{incoming.map(renderCard)}</div> : <p>No new appointment requests.</p>}</section>
+      {!customerView && <section><h2>Incoming requests{incoming.length ? ` (${incoming.length})` : ""}</h2>{incoming.length ? <div className="feature-columns">{incoming.map(renderCard)}</div> : <p>No new appointment requests.</p>}</section>}
       <section><h2>Requests you sent{outgoing.length ? ` (${outgoing.length})` : ""}</h2>{outgoing.length ? <div className="feature-columns">{outgoing.map(renderCard)}</div> : <p>No requests awaiting a response.</p>}</section>
       <section><h2>Upcoming appointments</h2>{active.length ? <div className="feature-columns">{active.map(renderCard)}</div> : <p>No active appointments.</p>}</section>
       <details><summary>Past and closed requests ({history.length})</summary>{history.length ? <div className="feature-columns">{history.map(renderCard)}</div> : <p>No past appointments.</p>}</details>
```

### app/dashboard/customer/page.tsx

```diff
@@ -0,0 +1,48 @@
+import Link from "next/link";
+import { redirect } from "next/navigation";
+import SiteHeader from "../../components/SiteHeader";
+import SiteFooter from "../../components/SiteFooter";
+import { getCurrentIdentity } from "@/lib/auth";
+import { createClient } from "@/lib/supabase/server";
+import { customerSetupDestination, shouldOpenCustomerHome } from "@/lib/customer-workspace";
+
+export const dynamic = "force-dynamic";
+
+export default async function CustomerWorkspacePage() {
+  const identity = await getCurrentIdentity();
+  if (!identity) redirect("/login?next=/dashboard/customer");
+  if (identity.profile?.account_status !== "active") redirect("/dashboard?section=account");
+
+  const isCustomerOnly = shouldOpenCustomerHome(identity);
+  const db = await createClient();
+  if (identity.profile.primary_role === "user") {
+    const { data, error } = await db.from("registration_completion_gate")
+      .select("review_status,completed_at").eq("user_id", identity.userId).maybeSingle();
+    const destination = customerSetupDestination(data, Boolean(error));
+    if (destination) redirect(destination);
+  }
+  const { count, error: appointmentsError } = await db.from("vet_appointments")
+    .select("id", { count: "exact", head: true })
+    .eq("requester_id", identity.userId).in("status", ["requested", "scheduled"]);
+
+  return <main>
+    <SiteHeader />
+    <section className="section">
+      <div className="shell">
+        <div className="section-heading">
+          <span className="section-kicker">CUSTOMER WORKSPACE</span>
+          <h1>Find care for your animals.</h1>
+          <p>You are using your existing VetConnect account as a customer.</p>
+          <div className="card-actions"><Link className="button button-secondary" href="/dashboard?section=account">Account settings</Link>{!isCustomerOnly && <Link className="button button-primary" href="/dashboard">Switch to provider workspace</Link>}</div>
+        </div>
+        <div className="feature-columns">
+          <article className="backend-form-card"><h2>Find a veterinarian</h2><p>Search the public directory. Only listed availability can be requested.</p><Link className="button button-primary" href="/vets">Find a Vet</Link></article>
+          <article className="backend-form-card"><h2>My appointments</h2><p>{appointmentsError || count === null ? "Appointment summary is temporarily unavailable. Open your appointments to retry." : count === 0 ? "No pending or scheduled appointments." : `${count} pending or scheduled appointment${count === 1 ? "" : "s"}.`}</p><Link className="button button-secondary" href="/dashboard/appointments?view=customer">Open my appointments</Link></article>
+          <article className="backend-form-card"><h2>Find a clinic</h2><p>Browse reviewed clinics and their listed services.</p><Link className="button button-secondary" href="/clinics">Find a clinic</Link></article>
+          {process.env.VETCONNECT_CLINICAL_PILOT === "true" ? <article className="backend-form-card"><h2>My animals</h2><p>Manage your private animal records.</p><Link className="button button-secondary" href="/dashboard/clinical">Open My animals</Link></article> : <article className="backend-form-card"><h2>My animals</h2><p>Animal records are not enabled for this workspace yet.</p><span>Not available yet</span></article>}
+        </div>
+      </div>
+    </section>
+    <SiteFooter />
+  </main>;
+}
```

### app/dashboard/page.tsx

```diff
@@ -11,6 +11,7 @@ import { signOutAction } from "../auth/actions";
 import { updateProfileAction } from "./actions";
 import { getCurrentIdentity, isAdminRole } from "@/lib/auth";
 import { createClient } from "@/lib/supabase/server";
+import { shouldOpenCustomerHome } from "@/lib/customer-workspace";
 import { isSupabaseConfigured } from "@/lib/supabase/config";
 
 export const dynamic = "force-dynamic";
@@ -43,7 +44,7 @@ const sectorOptions = [
 export default async function DashboardPage({
   searchParams,
 }: {
-  searchParams: Promise<{ error?: string; message?: string }>;
+  searchParams: Promise<{ error?: string; message?: string; section?: string }>;
 }) {
   const params = await searchParams;
   if (!isSupabaseConfigured()) {
@@ -72,6 +73,7 @@ export default async function DashboardPage({
 
   const identity = await getCurrentIdentity();
   if (!identity) redirect("/login?next=/dashboard");
+  if (!params.error && !params.message && shouldOpenCustomerHome(identity, params.section)) redirect("/dashboard/customer");
   const supabase = await createClient();
   const role = identity.profile?.primary_role ?? identity.roles[0] ?? "user";
   const isAdmin = identity.roles.some(isAdminRole);
@@ -182,7 +184,8 @@ export default async function DashboardPage({
         <p>Open your connected workspaces to manage your records. Availability and commercial activity depend on your approved services and permissions.</p>
         <div className="workspace-record-list">
           {process.env.VETCONNECT_CLINICAL_PILOT === "true" && <article><div><h3>Animal health</h3><p>Register and view your animals.</p></div><Link className="button button-secondary" href="/dashboard/clinical">My animals</Link></article>}
-          <article><div><h3>My appointments</h3><p>View your booking requests and appointment history.</p></div><Link className="button button-secondary" href="/dashboard/appointments">Open appointments</Link></article>
+          <article><div><h3>Use VetConnect as a customer</h3><p>Find care and view the requests you made, without leaving this account.</p></div><Link className="button button-secondary" href="/dashboard/customer">Open Customer workspace</Link></article>
+          {role !== "user" && <article><div><h3>Provider appointments</h3><p>Open your professional appointment workspace.</p></div><Link className="button button-secondary" href="/dashboard/appointments">Open appointments</Link></article>}
           {canUseCareer&&<article><div><h3>My professional profile</h3><p>Photo, expertise, education, credentials and career details.</p></div><Link className="button button-secondary" href="/dashboard/professional">Manage profile</Link></article>}
           {identity.roles.some(item=>["veterinarian","professional","company"].includes(item))&&<article><div><h3>Clinics, services and appointments</h3><p>Manage clinic bookings and open the veterinarian appointment inbox.</p></div><div className="card-actions"><Link className="button button-secondary" href="/dashboard/clinics">Clinic workspace</Link></div></article>}
           {identity.roles.includes("veterinarian")&&<article><div><h3>My veterinary services</h3><p>Choose whether to offer veterinary services. Set up your practice separately from your career profile.</p></div><Link className="button button-secondary" href="/dashboard/veterinary-services">Manage veterinary services</Link></article>}
```

### app/login/page.tsx

```diff
@@ -67,8 +67,8 @@ export default async function LoginPage({
               Authentication emails are sent by VetConnect Pakistan. Check your
               spam folder if the message is delayed.
             </div>
-            <FormSubmitButton pendingLabel="Sending code...">
-              Send verification code
+            <FormSubmitButton pendingLabel="Requesting email...">
+              Send verification email
             </FormSubmitButton>
             <p className="auth-bottom">
               Don&apos;t have an account?{" "}
```

### app/register/RegistrationDetails.tsx

```diff
@@ -277,8 +277,46 @@ export default function RegistrationDetails({ role, clinic = false }: { role: st
     <div><label htmlFor="lab-tests">Tests / services offered *</label><input id="lab-tests" name="tests_offered" maxLength={250} required /></div>
     <div><label htmlFor="lab-location">Laboratory street address *</label><input id="lab-location" name="lab_location" maxLength={250} required /></div>
   </>;
+  return <CustomerRegistrationFields />;
+}
+
+const customerInterests: Record<string, string[]> = {
+  "Pet Owner": ["Dogs", "Cats", "Rabbits", "Pet birds"],
+  "Farmer / Livestock Owner": ["Cattle", "Buffalo", "Goats", "Sheep", "Camels", "Equines"],
+  "Dairy Farmer": ["Dairy cattle", "Dairy buffalo", "Dairy goats"],
+  "Poultry Farmer": ["Broilers", "Layers", "Breeders", "Backyard poultry"],
+  "Fisheries / Aquaculture Producer": ["Freshwater fish", "Marine fish", "Shrimp", "Hatchery"],
+  "Shopkeeper / Retailer": [],
+  "Other Animal Owner": [],
+};
+
+export function CustomerRegistrationFields({ savedType = "", savedInterest = "" }: {
+  savedType?: string;
+  savedInterest?: string;
+}) {
+  const [customerType, setCustomerType] = useState(savedType);
+  const [interest, setInterest] = useState(savedInterest);
+  const options = Object.keys(customerInterests);
+  const suggestions = options.includes(customerType) ? customerInterests[customerType] : [];
   return <>
-    <div><label htmlFor="customer-type">Customer profile *</label><select id="customer-type" name="customer_type" required><option>Pet Owner</option><option>Farmer / Livestock Owner</option><option>Poultry Farmer</option><option>Shopkeeper / Retailer</option><option>Other Animal Owner</option></select></div>
-    <div><label htmlFor="animal-interest">Animal species / service interests</label><input name="animal_interest" id="animal-interest" maxLength={180} /></div>
+    <div>
+      <label htmlFor="customer-type">Which best describes you? *</label>
+      <select id="customer-type" name="customer_type" required
+        value={customerType} onChange={event => setCustomerType(event.target.value)}>
+        <option value="" disabled>Choose one</option>
+        {savedType && !options.includes(savedType) && <option>{savedType}</option>}
+        {options.map(option => <option key={option}>{option}</option>)}
+      </select>
+    </div>
+    <div>
+      <label htmlFor="animal-interest">Animals or services of interest (optional)</label>
+      {suggestions.length > 0 && <div role="group" aria-label="Quick choices">
+        {suggestions.map(option => <button key={option} type="button" className="button button-secondary"
+          style={{ margin: "0 .25rem .25rem 0", minHeight: 44 }}
+          aria-pressed={interest === option} onClick={() => setInterest(interest === option ? "" : option)}>{option}</button>)}
+      </div>}
+      <input name="animal_interest" id="animal-interest" value={interest}
+        onChange={event => setInterest(event.target.value)} maxLength={180} placeholder="Or type something else" />
+    </div>
   </>;
 }
```

### app/register/complete/RegistrationEvidenceForm.tsx

```diff
@@ -9,7 +9,6 @@ type SavedEvidence = { document_type: string; original_filename: string; verific
 const safeName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "evidence";
 
 export default function RegistrationEvidenceForm({ requirements, saved }: { requirements: EvidenceRequirement[]; saved: SavedEvidence[] }) {
-  const client = createClient();
   const initial = saved.reduce<Record<string,string>>((result, x) => {
     if (["draft","rejected"].includes(x.verification_status) && !result[x.document_type]) result[x.document_type] = x.original_filename;
     return result;
@@ -30,6 +29,8 @@ export default function RegistrationEvidenceForm({ requirements, saved }: { requ
     uploadInFlight.current = true;
     setBusy(type);setError("");
     try {
+      // A browser configuration failure should not crash the whole registration page.
+      const client = createClient();
       const {data:auth,error:authError} = await client.auth.getUser();
       if (authError || !auth.user) throw new Error("Sign in again to continue your saved registration.");
       const path = auth.user.id + "/" + crypto.randomUUID() + "-" + safeName(file.name);
```

### app/register/complete/actions.ts

```diff
@@ -97,3 +97,24 @@ export async function saveRegistrationProfileDraftAction(formData: FormData) {
   revalidatePath("/register/complete");
   redirect("/register/complete?message=Professional%20draft%20saved.");
 }
+
+export async function saveCustomerRegistrationDraftAction(formData: FormData) {
+  const { supabase, user, role, metadata } = await currentRegistration();
+  if (role !== "user") redirect("/register/complete");
+
+  const customerType = String(formData.get("customer_type") ?? "").trim();
+  const animalInterest = String(formData.get("animal_interest") ?? "").trim();
+  if (!customerType || [customerType, animalInterest].some(value => value.length > 180 || /[<>\u0000-\u001f]/.test(value))) {
+    redirect("/register/complete?error=" + encodeURIComponent("Please check your customer type and animal interests."));
+  }
+
+  const issue = await persistRegisteredCategoryDetails(supabase, user.id, {
+    ...metadata,
+    customer_type: customerType,
+    animal_interest: animalInterest,
+  }, { replaceSavedDetails: true });
+  if (issue) redirect("/register/complete?error=" + encodeURIComponent(issue));
+
+  revalidatePath("/register/complete");
+  redirect("/register/complete?message=" + encodeURIComponent("Customer profile draft saved."));
+}
```

### app/register/complete/page.tsx

```diff
@@ -1,7 +1,8 @@
 import { registrationDraftMetadata } from "@/lib/registration-persistence";
 import { signOutAction } from "../../auth/actions";
-import { saveRegistrationProfileDraftAction } from "./actions";
+import { saveCustomerRegistrationDraftAction, saveRegistrationProfileDraftAction } from "./actions";
 import { redirect } from "next/navigation";
+import { CustomerRegistrationFields } from "../RegistrationDetails";
 import SiteHeader from "../../components/SiteHeader";
 import SiteFooter from "../../components/SiteFooter";
 import FormMessage from "../../components/FormMessage";
@@ -40,9 +41,9 @@ export default async function CompleteRegistrationPage({
         <div className="shell">
           <div className="backend-form-card vc-register-specific">
             <div className="section-heading">
-              <span className="section-kicker">IDENTITY AND CREDENTIAL CHECK</span>
-              <h1>Complete your registration</h1>
-              <p>{role === "company" ? "Your company registration is saved as a private application. Complete the required business evidence below. Your management workspace becomes available after approval and company membership activation." : "Upload the documents required for your selected category. Files are saved privately as you upload them. Nothing becomes public until an administrator approves your application."}</p>
+              <span className="section-kicker">{role === "user" ? "CUSTOMER SETUP" : "IDENTITY AND CREDENTIAL CHECK"}</span>
+              <h1>{role === "user" ? "Finish your customer setup" : "Complete your registration"}</h1>
+              <p>{role === "user" ? "You are signed in. Check your customer details, then add your profile photo and submit for review." : role === "company" ? "Your company registration is saved as a private application. Complete the required business evidence below. Your management workspace becomes available after approval and company membership activation." : "Upload the documents required for your selected category. Files are saved privately as you upload them. Nothing becomes public until an administrator approves your application."}</p>
             </div>
             <FormMessage error={!registrationReady ? "Registration completion is temporarily unavailable. Please contact VetConnect support, then sign in with the same email to continue. Do not upload identity documents until this step is available." : params.error} />
             {registrationReady && ["veterinarian", "candidate", "professional"].includes(role) && <form action={saveRegistrationProfileDraftAction} className="backend-form-card">
@@ -56,8 +57,22 @@ export default async function CompleteRegistrationPage({
               </div>
               <button type="submit" className="button button-primary">Save professional draft</button>
             </form>}
-            {registrationReady && <RegistrationEvidenceForm requirements={requirements} saved={existing.data ?? []} />}
-            <p className="form-help">Your submitted qualifications and business credentials are kept private for category verification. Do not submit another person’s documents.</p>
+            {registrationReady && role === "user" && <form action={saveCustomerRegistrationDraftAction} className="backend-form-card">
+              <h2>1. Check your customer details</h2>
+              {params.message && <p role="status">{params.message}</p>}
+              <div className="form-grid">
+                <CustomerRegistrationFields
+                  savedType={String(savedMetadata.customer_type ?? "")}
+                  savedInterest={String(savedMetadata.animal_interest ?? "")}
+                />
+              </div>
+              <button type="submit" className="button button-secondary">Save customer details</button>
+            </form>}
+            {registrationReady && <section aria-label={role === "user" ? "Photo and submission" : "Registration evidence"}>
+              {role === "user" && <><h2>2. Add your photo and submit</h2><p>For customer registration, only your profile photo is requested. No CNIC or professional documents are required.</p></>}
+              <RegistrationEvidenceForm requirements={requirements} saved={existing.data ?? []} />
+            </section>}
+            {role !== "user" && <p className="form-help">Your submitted qualifications and business credentials are kept private for category verification. Do not submit another person’s documents.</p>}
             {["candidate","professional","veterinarian"].includes(role)&&<p><a className="button button-primary" href="/career">Continue with your private CV and job interests</a></p>}
             <LinkBack />
           </div>
```

### app/register/page.tsx

```diff
@@ -5,7 +5,6 @@ import FormMessage from "../components/FormMessage";
 import FormSubmitButton from "../components/FormSubmitButton";
 import { requestRegistrationOtpAction } from "../auth/actions";
 import { isAllowedSelfRegistrationRole } from "@/lib/auth";
-import RegistrationPathwaySelect from "./RegistrationPathwaySelect";
 import RegistrationDetails, { PakistanCityField } from "./RegistrationDetails";
 
 const roles = [
@@ -47,6 +46,7 @@ export default async function RegisterPage({
   searchParams: Promise<{
     role?: string;
     intent?: string;
+    path?: string;
     error?: string;
     message?: string;
   }>;
@@ -61,6 +61,8 @@ export default async function RegisterPage({
       ? params.role
       : "";
 
+  const choosingProvider = !selectedRole && params.path === "provider";
+
   return (
     <main>
       <SiteHeader />
@@ -73,38 +75,39 @@ export default async function RegisterPage({
             <h1>Create your account.</h1>
 
             <p>
-              Select an account type, complete the form and verify the code sent
-              to your email address.
+              One email and one sign-in. Choose what you want to do first.
             </p>
           </div>
 
-          <div className="register-grid">
-            {roles.map((role, index) => (
-              <article
-                className={
-                  selectedRole === role[0] && !clinicIntent
-                    ? "selected-role-card"
-                    : ""
-                }
-                key={role[0]}
-              >
+          {!selectedRole && !choosingProvider && <div className="register-grid">
+            <article><h2>Find care or services</h2><p>Get to your Customer dashboard to find a vet or clinic and see your own bookings.</p><Link className="button button-primary button-full" href="/register?role=user#registration">Continue as a customer</Link></article>
+            <article><h2>Professional, careers or business</h2><p>Make a professional profile, apply for jobs, hire, or offer eligible veterinary services.</p><Link className="button button-primary button-full" href="/register?path=provider">Choose your work area</Link></article>
+          </div>}
+          {choosingProvider && <section className="section-heading" aria-labelledby="work-options">
+            <Link href="/register">Back to registration choices</Link>
+            <h2 id="work-options">Choose what you want to do</h2>
+            <p>A professional profile or a Careers account does not list you for clinical appointments.</p>
+          </section>}
+          {choosingProvider && <div className="register-grid">
+            {roles.filter(([key]) => key !== "user" && key !== "candidate").map((role, index) => (
+              <article key={role[0]}>
                 <span>{String(index + 1).padStart(2, "0")}</span>
 
-                <h2>{role[1]}</h2>
+                <h2>{role[0] === "veterinarian" ? "Veterinarian" : role[0] === "professional" ? "Create a professional profile" : role[0] === "company" ? "Company / HR" : role[1]}</h2>
 
-                <p>{role[2]}</p>
+                <p>{role[0] === "professional" ? "Show your experience and qualifications. No veterinary bookings are enabled from this profile." : role[0] === "company" ? "Manage a business profile, vacancies and hiring." : role[2]}</p>
 
                 <Link
                   className="button button-primary button-full"
                   href={`/register?role=${role[0]}#registration`}
                 >
-                  Select account type
+                  {role[0] === "veterinarian" ? "Continue as a veterinarian" : role[0] === "professional" ? "Build my profile" : role[0] === "company" ? "Open company registration" : "Register a diagnostic lab"}
                 </Link>
               </article>
             ))}
 
-            <article className={clinicIntent ? "selected-role-card" : ""}>
-              <span>07</span>
+            <article>
+              <span>05</span>
 
               <h2>Clinic / Veterinary Hospital</h2>
 
@@ -117,23 +120,24 @@ export default async function RegisterPage({
                 className="button button-primary button-full"
                 href="/register?role=company&intent=clinic#registration"
               >
-                Select account type
+                Register a clinic
               </Link>
             </article>
-          </div>
+            <article><span>06</span><h2>Student / Job seeker</h2><p>Build your CV, find internships, or apply for jobs.</p><Link className="button button-primary button-full" href="/register?role=candidate#registration">Continue to Careers</Link></article>
+          </div>}
 
-          {selectedRole ? <form
+          {selectedRole && <form
             id="registration"
             className="backend-form-card vc-register-specific"
             action={requestRegistrationOtpAction}
           >
             <div className="section-heading">
               <span className="section-kicker">SELECTED REGISTRATION PATHWAY</span>
               <h2>{clinicIntent ? "Clinic / Veterinary Hospital" : roles.find(item=>item[0]===selectedRole)?.[1]} registration</h2>
-              <p>Only fields relevant to your category are shown. Choose another card above to change your registration pathway. After email confirmation, complete the documents and verification steps required for your category. Company management details can be added in the dashboard.</p>
+              <p>{selectedRole === "user" ? "Enter your basic details, then verify your email. You can continue with the same account." : "Enter the details for this pathway, then verify your email."}</p>
+              <p><Link href="/register">Change registration purpose</Link></p>
             </div>
             <FormMessage error={params.error} message={params.message}/>
-            <RegistrationPathwaySelect value={clinicIntent ? "clinic" : selectedRole}/>
             <p className="form-help"><strong>Registration and verification fee: PKR 0. Free of cost.</strong> No payment is required. After email verification, sign in with the same email to resume your saved application.</p>
             <input type="hidden" name="role" value={selectedRole}/>
             {clinicIntent&&<input type="hidden" name="registration_intent" value="clinic"/>}
@@ -144,13 +148,9 @@ export default async function RegisterPage({
               <PakistanCityField id="city" name="city" label="City / town *" required singleInput={selectedRole === "company" && !clinicIntent}/>
               <RegistrationDetails role={selectedRole} clinic={clinicIntent} key={clinicIntent ? "clinic" : selectedRole}/>
             </div>
-            <p className="form-help">Email confirmation is the first step. Your registration remains incomplete until you upload your CNIC and category-specific identity, degree, licence, or business evidence. Files are collected in a private verification area and are not shown on public profiles.</p>
-            <FormSubmitButton pendingLabel="Sending code...">Send registration code</FormSubmitButton>
-          </form> : <section id="registration" className="backend-form-card vc-register-choice" aria-labelledby="select-path-heading">
-            <span className="section-kicker">FIRST STEP</span>
-            <h2 id="select-path-heading">Select your registration category above</h2>
-            <p>Veterinarians, veterinary students, allied professionals, employers, clinics, laboratories and customers have different registration fields. No category is chosen automatically.</p>
-          </section>}
+            <p className="form-help">{selectedRole === "user" ? "After email verification, add your customer profile photo privately and submit for review." : "After email verification, upload only the private documents requested for your category. They are not shown on public profiles."}</p>
+            <FormSubmitButton pendingLabel="Requesting email...">Send verification email</FormSubmitButton>
+          </form>}
 
           <p className="center-note">
             Already registered? <Link href="/login">Sign in</Link>
```

### app/verify-email/page.tsx

```diff
@@ -31,15 +31,16 @@ export default async function VerifyEmailPage({
         <div className="single-form-shell">
           <form className="auth-card" action={verifyEmailOtpAction}>
             <span className="section-kicker">EMAIL VERIFICATION</span>
-            <h1>Enter your verification code.</h1>
+            <h1>Check your email.</h1>
             <p>
-              A code was sent to <b>{email || "your email address"}</b>.
+              We requested a verification email for <b>{email || "your email address"}</b>.
             </p>
+            <p>If the email contains <strong>Confirm email address</strong> or a sign-in link, open it in this same browser. If it contains a code, enter it below. Use the latest email and check Spam before requesting another one.</p>
             <FormMessage error={params.error} message={params.message} />
             <input type="hidden" name="email" value={email} />
             <input type="hidden" name="mode" value={mode} />
             <input type="hidden" name="next" value={next} />
-            <label htmlFor="token">Six-digit code</label>
+            <label htmlFor="token">Verification code (only if your email includes one)</label>
             <input
               id="token"
               name="token"
@@ -63,7 +64,7 @@ export default async function VerifyEmailPage({
               className="button button-secondary"
               pendingLabel="Sending..."
             >
-              Resend code
+              Resend verification email
             </FormSubmitButton>
             <Link href={mode === "register" ? "/register" : "/login"}>
               Use another email
```

### docs/pr187-release-acceptance.md

```diff
@@ -0,0 +1,29 @@
+# PR #187 consolidated acceptance register — 7 December 2026
+
+This is a release checklist, not evidence of execution. Production OTP, SMTP, API keys, redirects and database configuration are frozen. Never run write tests against production or use real customer records in preview. Confirm isolated fixture target before authenticated E2E; if unavailable, mark blocked. Preserve approved navy/orange UI. Do not merge wholesale until authentication-related diff is reconciled with freeze.
+
+| Area | Required test / acceptance | Status |
+|---|---|---|
+| Customer registration | New and existing synthetic accounts; verification, completion page, draft save, upload, refresh, submit once, pending/rejected review | Browser QA pending |
+| Multi-role switching | Same identity customer/provider navigation; additional role application and approval; deny unapproved privileges | Routing regression tests added; E2E pending |
+| Basic forms | Inventory every role and module; valid/invalid inputs, failed network, retries, persistence, duplicate protection | Partial implementation |
+| Customer dashboard | Empty/populated states, profile edit, own appointments and records, accessible links | Browser QA pending |
+| Admin verification | Approve/reject/correction/resubmit, audit and credential-specific badges | E2E pending |
+| Database security | Ownership/RLS matrix, anon vs authenticated, unauthorized direct actions, storage privacy | Runtime QA pending |
+| System integration | UI/API/storage/database consistency and failure recovery | Pending |
+| Professional profiling | Six-step profile, PVMC separation, location, experience and public/private fields | Pending |
+| Clinics | Approval, services, staff authorization, availability and booking | Pending |
+| Animal management | Individual/flock/herd/aquatic record, species-specific validation, lifecycle, ownership | Pending |
+| Appointments | Concurrent booking, provider-wide overlap, requester isolation, reschedule/cancel | Pending |
+| Clinical/consultation | Verified provider eligibility, session access, audio/video, prescription/lab/vaccination and follow-up | Pending |
+| Payment/wallet | Sandbox only: failure, success, duplicate callback, refund, receipt and reconciliation | Pending |
+| Notifications | Correct recipient, secure links, failed delivery/retry, read status | Pending |
+| Directories | Province/district/tehsil/city filters; anonymous approved listings only | Pending |
+| Marketplace/jobs | Product inventory, cart/order/checkout, payment sandbox; jobs publish/apply/permissions | Pending |
+| Responsive frontend | 320–1440px, keyboard, focus, 200% zoom, no overflow, approved design | Pending |
+| Images/performance | Consented authentic assets; mobile crops; performance and visual regression | Pending |
+
+## Automated evidence
+Previous exact head 79d43097bc15d39ac639270c8a1a63a09230c960: VetConnect CI and Clinical add-on QA success. New routing tests at 2df401da9159dfd7e35752a3bc8943f01fdde975 require fresh CI. npm check runs audit, lint, test, typecheck and build. Record exact head and job results. Source assertions and unit tests do not replace authenticated browser/database acceptance.
+
+No module should be called verified complete without dated test evidence, environment, expected/actual outcome and reviewer. No production merge or deployment is authorized by this checklist alone.
```

### docs/vetconnect-customer-provider-workspaces.md

```diff
@@ -0,0 +1,32 @@
+# VetConnect: one sign-in, two workspaces
+6 December 2026 · PR #187 · Review build only
+
+## What the Android screenshots established
+The signed-in customer form rendered on a Vercel hostname. A single-choice category picker covered most of the screen, the combined species/service datalist opened the keyboard, and the page offered two buttons without an explicit order. The first form mentioned CNIC while the signed-in customer form requested only a profile photo and said identity documents were not required. The screenshot does not prove that Save, upload, or administrator submission succeeded, or identify the exact commit of that Preview.
+
+## A to Z
+| Step | Customer: find or receive services | Provider: offer services |
+| --- | --- | --- |
+| Entry and identity | Find care or services → basic profile → one email code → customer setup. | Offer services → veterinarian, clinic, allied professional, company or laboratory → same identity with role-specific application. Careers is a separate pathway, not a service-provider badge. |
+| First setup | Show only customer details, then the profile photo and review required by current policy. Lightweight choices do not replace saving the real animal. | Request only category-relevant evidence. A verified email is not provider approval or a PVMC credential. Existing reviews stay as they are. |
+| Workspace | Open Customer workspace from My VetConnect without changing email or role. Find a Vet and records of requests made as a customer. | Use existing provider tools and permission checks. A veterinarian's personal appointments remain in the customer view, not as patient requests. |
+| Animals and availability | Add an animal, herd, flock or aquatic unit later in My Animals. Select the specific animal when booking; filter by eligible species and location. | Publish services and hours with validated credentials and approved species/clinic relationships. |
+| Booking and payment | One reference for request, status, authorized cancellation or time change, and payment/receipt when applicable. | See only assigned/permitted requests, approve or decline or review a time change. Prevent overlap in the database; keep the old slot until a new one is confirmed. |
+| Care and follow-up | Open private clinical notes, prescriptions, lab results and reminders for the relevant animal only. | Authorized clinician records the visit, with the clinician's identity and date, and schedules follow-up. No clinical attachments in ordinary email. |
+| Return and privacy | Resume the same record on a second device; notifications land on the correct workspace. | Workspace navigation is not authorization. Changing views never changes primary role, approval status, provider credentials, or data visibility rules. |
+
+## Included in this branch
+- Two purpose-based entry points; existing direct registration URLs still work. Careers stays separately reachable.
+- Real tappable quick suggestions plus an optional text field, instead of the keyboard-first datalist. Current customer profile and evidence policy is unchanged; misleading CNIC copy was removed.
+- Same-account customer workspace, with an owner-filtered appointments list and calendar; provider tools stay separate. Existing cancel RPC and database permissions are retained. The workspace does not self-add provider privileges, register a second identity, or activate the clinical pilot.
+
+## Signed-in acceptance still required
+1. Android and desktop: login once by OTP; open the final page, choose a quick option without the keyboard, save, refresh, select a fictional photo and submit once. Verify pending/rejected/approved cases.
+2. Sign in as one eligible synthetic veterinarian. Switch to customer view and back with the same ID; the customer list/calendar must include only their own outgoing requests, never their patients' bookings. A second unrelated account cannot see or cancel them. Verify the existing provider view and reviews still work.
+3. No claim yet that an ordinary customer can apply for and gain a verified provider workspace without a separate registration flow. That path must attach a separate reviewed application to the same account.
+4. Clinical register, animal-to-booking linkage, reschedule request/approval within one booking ID, payment, and scheduled email need separate end-to-end acceptance, using staging and test inboxes only. Verify Preview uses the isolated database before using any fixture accounts.
+
+## Customer home and staging boundary
+Active customer-only accounts now open the Customer workspace by default. Profile settings remain available. A new or correction-requested customer resumes completion, and a submitted pending customer sees application status. Existing providers continue to enter their provider workspace and can switch to the customer view without changing roles. The summary count and calendar use the signed-in requester identity. The two new routing tests cover the default and review routing.
+
+The QA branch uses branch-specific Preview Supabase settings for the dedicated staging project; this change does not alter Production settings. Do not use a real customer account or identity document in the Preview. Before release, verify the rebuilt branch targets staging and complete signed-in acceptance with synthetic accounts. A passing build or a mocked OTP/upload is not verified email delivery or hosted database acceptance.
```

### docs/vetconnect-email-verification-qa.md

```diff
@@ -0,0 +1,20 @@
+# Email verification QA
+6 December 2026 · VetConnect · staging/Preview
+
+## Observed
+The Android verification screen asked for a six-digit code. The email that arrived in the inbox contained only a Supabase "Confirm email address" link. A scoped read-only staging check confirmed the email was verified, but there was no completed sign-in, saved customer details, photo, or submitted registration. Do not call this a delivery failure or a successful dashboard test. Do not reuse confirmation links from chat or log tokens.
+
+## Application change
+Keep one login form. Tell users to open the confirmation or sign-in link in the browser they used, or enter a code if their message includes one. The first registration screen has two entry choices: Customer, or Professional / Careers / Business. On the latter, a professional can make a profile without veterinary booking, students and job seekers go to Careers, companies and HR go to hiring/business tools, and eligible veterinarians/clinics use the clinical provider path. Roles, required evidence and permissions are unchanged.
+
+## Auth configuration to verify before merge
+1. In the **staging** Supabase Authentication → Email Templates settings, review both **Confirm signup** and **Magic Link**. If a six-digit code is the intended default, render `{{ .Token }}` in both, with a clear expiry note. If keeping link support, preserve the verified Supabase link flow as an alternative. The change to UI copy does not change the auth templates.
+2. Check the configured Site URL and Redirect URLs against the exact isolated QA host. Validate any confirmation link lands in the same staging application/browser and resumes the existing account through the existing server confirmation route. Do not use a broad allowlist, disable email confirmation, or point staging to the live site's dashboard. See https://supabase.com/docs/guides/auth/auth-email-templates .
+3. Test a new fictional signup and an existing fictional sign-in in a controlled inbox. Record email receipt, verification and session creation separately; then test draft persistence, review submission and correct customer landing. Also test a recently expired email and resend. Confirm no duplicate account or accidental provider privileges. Do not change Production Auth settings until the staging pairing passes.
+
+## Follow-up: sign-in link returned to localhost
+Staging Auth logs for the reported test window showed the fallback target as localhost:3000 and subsequent email request rate limiting (429). The app now explicitly requests /auth/confirm on an approved current deployment or stable branch origin. For repeated staging use, open the stable branch URL and allow exactly this URL in staging Supabase Authentication → URL Configuration:
+
+`https://vetconnect-git-qa-customer-registration-combined-vet-connectpk.vercel.app/auth/confirm`
+
+Then verify once with a fresh verification email after the provider limit clears. The current application does not raise or bypass mail limits. If Supabase still falls back, inspect that project's Site URL and redirect allowlist before retrying. Do not use a stale one-time link, and do not weaken Production rules.
```

### lib/auth-email-flow.ts

```diff
@@ -0,0 +1,27 @@
+type AuthLinkOrigins = { productionUrl?: string; deploymentUrl?: string; branchUrl?: string; isPreview?: boolean };
+
+function httpsOrigin(value?: string) {
+  if (!value) return undefined;
+  try {
+    const url = new URL(value.includes("://") ? value : "https://" + value);
+    return url.protocol === "https:" && !url.username && !url.password ? url.origin : undefined;
+  } catch {
+    return undefined;
+  }
+}
+
+export function authEmailCallback(originHeader: string | null, config: AuthLinkOrigins) {
+  const allowed = (config.isPreview
+    ? [httpsOrigin(config.deploymentUrl), httpsOrigin(config.branchUrl)]
+    : [httpsOrigin(config.productionUrl), "https://www.vetconnect.com.pk", "https://vetconnect.com.pk"])
+    .filter((origin): origin is string => Boolean(origin));
+  const origin = allowed.find(candidate => candidate === originHeader) ?? allowed[0];
+  return origin ? new URL("/auth/confirm", origin).toString() : undefined;
+}
+
+export function otpEmailError(error: { code?: string; message: string; status?: number }) {
+  if (error.code === "over_email_send_rate_limit" || error.status === 429) {
+    return "Too many verification emails were requested. Use the latest unused link or code in your inbox. If it no longer works, wait before requesting another email.";
+  }
+  return error.message;
+}
```

### lib/customer-workspace.ts

```diff
@@ -0,0 +1,22 @@
+// Home routing does not grant a role or change an existing registration.
+type Member = {
+  profile: { primary_role: string; account_status: string } | null;
+  roles: readonly string[];
+};
+type Gate = { review_status: string; completed_at: string | null };
+
+export function shouldOpenCustomerHome(identity: Member, section?: string) {
+  return section !== "account" &&
+    identity.profile?.account_status === "active" &&
+    identity.profile.primary_role === "user" &&
+    identity.roles.every(role => role === "user");
+}
+
+export function customerSetupDestination(gate: Gate | null, readFailed = false) {
+  if (readFailed) return "/dashboard?section=account&error=Registration%20status%20is%20temporarily%20unavailable.";
+  // Legacy members without a registration review keep their existing access.
+  if (!gate || gate.review_status === "approved") return null;
+  return gate.review_status === "pending" && gate.completed_at
+    ? "/register/status"
+    : "/register/complete";
+}
```

### lib/supabase/client.ts

```diff
@@ -1,7 +1,16 @@
 import { createBrowserClient } from "@supabase/ssr";
-import { requireSupabaseConfig } from "./config";
 
 export function createClient() {
-  const { url, publishableKey } = requireSupabaseConfig();
+  // Next.js embeds direct NEXT_PUBLIC_* references in the browser bundle.
+  // Do not import the server config, which reads node:process.
+  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
+  const publishableKey =
+    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
+    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
+
+  if (!url || !publishableKey) {
+    throw new Error("The secure upload service is temporarily unavailable. Please try again later with the same account.");
+  }
+
   return createBrowserClient(url, publishableKey);
 }
```

### package.json

```diff
@@ -8,7 +8,7 @@
     "start": "next start",
     "audit": "node scripts/audit-structure.mjs",
     "lint": "eslint .",
-    "test": "node --experimental-strip-types --test scripts/source.test.mjs scripts/phase1-security.test.mjs scripts/editor-dossier.test.mjs scripts/veterinary-credential.test.mjs scripts/registration-category.test.mjs scripts/registration-institution-aliases.test.mjs scripts/public-clinic-vet-affiliations.test.mjs scripts/registration-education.test.mjs scripts/master-data-normalization.test.mjs scripts/nonclinical-exception.test.mjs scripts/career-cv-defaults.test.mjs scripts/career-matching.test.mjs scripts/career-alerts-db.test.mjs scripts/career-cover-letter-db.test.mjs scripts/site-content.test.mjs scripts/workspace-navigation.test.mjs scripts/company-profile.test.mjs scripts/company-directory-search.test.mjs scripts/managed-clinic-records.test.mjs scripts/clinic-archive.test.mjs scripts/vetconnect-booking-price.test.mjs scripts/consultation-finance-policy.test.mjs scripts/consultation-candidate.test.mjs scripts/consultation-room-policy.test.mjs scripts/consultation-session-policy.test.mjs scripts/consultation-db.test.mjs scripts/vet-appointment-engine.test.mjs scripts/practice-access.test.mjs scripts/vet-practice-services.test.mjs scripts/vet-service-draft-sync.test.mjs scripts/clinical-addon.test.mjs scripts/clinical-rls.test.mjs scripts/animal-checkout-history.test.mjs scripts/clinical-test-visit.test.mjs scripts/public-clinic-compat.test.mjs scripts/public-clinic-view-privacy.test.mjs",
+    "test": "node --experimental-strip-types --test scripts/source.test.mjs scripts/phase1-security.test.mjs scripts/editor-dossier.test.mjs scripts/veterinary-credential.test.mjs scripts/registration-category.test.mjs scripts/registration-institution-aliases.test.mjs scripts/public-clinic-vet-affiliations.test.mjs scripts/registration-education.test.mjs scripts/master-data-normalization.test.mjs scripts/nonclinical-exception.test.mjs scripts/career-cv-defaults.test.mjs scripts/career-matching.test.mjs scripts/career-alerts-db.test.mjs scripts/career-cover-letter-db.test.mjs scripts/site-content.test.mjs scripts/workspace-navigation.test.mjs scripts/customer-workspace-routing.test.mjs scripts/company-profile.test.mjs scripts/company-directory-search.test.mjs scripts/managed-clinic-records.test.mjs scripts/clinic-archive.test.mjs scripts/vetconnect-booking-price.test.mjs scripts/consultation-finance-policy.test.mjs scripts/consultation-candidate.test.mjs scripts/consultation-room-policy.test.mjs scripts/consultation-session-policy.test.mjs scripts/consultation-db.test.mjs scripts/vet-appointment-engine.test.mjs scripts/practice-access.test.mjs scripts/vet-practice-services.test.mjs scripts/vet-service-draft-sync.test.mjs scripts/clinical-addon.test.mjs scripts/clinical-rls.test.mjs scripts/animal-checkout-history.test.mjs scripts/clinical-test-visit.test.mjs scripts/public-clinic-compat.test.mjs scripts/public-clinic-view-privacy.test.mjs",
     "typecheck": "tsc --noEmit",
     "security:audit": "npm audit --audit-level=high",
     "check": "npm run audit && npm run lint && npm test && npm run typecheck && npm run build",
```

### scripts/customer-workspace-routing.test.mjs

```diff
@@ -0,0 +1,39 @@
+import assert from "node:assert/strict";
+import { test } from "node:test";
+import { customerSetupDestination, shouldOpenCustomerHome } from "../lib/customer-workspace.ts";
+
+test("Only active customer-only accounts default to the customer workspace", () => {
+  const member = { profile: { primary_role: "user", account_status: "active" }, roles: ["user"] };
+  assert.equal(shouldOpenCustomerHome(member), true);
+  assert.equal(shouldOpenCustomerHome(member, "account"), false);
+  assert.equal(shouldOpenCustomerHome({ ...member, roles: ["user", "veterinarian"] }), false);
+  assert.equal(shouldOpenCustomerHome({ ...member, profile: { ...member.profile, primary_role: "veterinarian" }}), false);
+  assert.equal(shouldOpenCustomerHome({ ...member, profile: { ...member.profile, account_status: "suspended" }}), false);
+  assert.equal(shouldOpenCustomerHome({ profile: null, roles: [] }), false);
+});
+
+test("Customer home resumes onboarding instead of bypassing review", () => {
+  assert.equal(customerSetupDestination(null), null);
+  assert.equal(customerSetupDestination({ review_status: "approved", completed_at: "yesterday" }), null);
+  assert.equal(customerSetupDestination({ review_status: "pending", completed_at: null }), "/register/complete");
+  assert.equal(customerSetupDestination({ review_status: "pending", completed_at: "yesterday" }), "/register/status");
+  assert.equal(customerSetupDestination({ review_status: "rejected", completed_at: "yesterday" }), "/register/complete");
+  assert.match(customerSetupDestination(null, true), /^\/dashboard\?section=account&error=/);
+});
+
+test("Customer setup preserves review and rejects unavailable gate reads even with cached approval", () => {
+  const approved = { review_status: "approved", completed_at: "2026-12-07" };
+  assert.match(customerSetupDestination(approved, true), /^\/dashboard\?section=account&error=/);
+  assert.equal(customerSetupDestination({ review_status: "correction_requested", completed_at: "2026-12-07" }), "/register/complete");
+  assert.equal(customerSetupDestination({ review_status: "unknown", completed_at: null }), "/register/complete");
+});
+
+test("Provider memberships and inactive accounts do not default to customer home", () => {
+  const profile = { primary_role: "user", account_status: "active" };
+  for (const role of ["veterinarian", "professional", "company", "candidate", "laboratory", "admin"]) {
+    assert.equal(shouldOpenCustomerHome({ profile, roles: ["user", role] }), false);
+  }
+  for (const status of ["pending", "suspended", "inactive"]) {
+    assert.equal(shouldOpenCustomerHome({ profile: { ...profile, account_status: status }, roles: ["user"] }), false);
+  }
+});
```

### scripts/registration-category.test.mjs

```diff
@@ -6,9 +6,13 @@ const read=(path)=>readFileSync(path,"utf8");
 test("Registration selection renders category-specific forms without default veterinarian",()=>{
  const src=read("app/register/page.tsx");
  const fields=read("app/register/RegistrationDetails.tsx");
- assert.match(src,/selectedRole \? <form/);
+ assert.match(src,/\{selectedRole && <form/);
  assert.match(src,/RegistrationDetails role=\{selectedRole\}/);
- assert.match(src,/Select your registration category above/);
+ assert.match(src,/!selectedRole && !choosingProvider && <div/);
+ assert.match(src,/href="\/register\?role=user#registration"/);
+ assert.match(src,/href="\/register\?path=provider"/);
+ assert.match(src,/choosingProvider && <div/);
+ assert.match(src,/key !== "user" && key !== "candidate"/);
  for(const path of ["veterinarian","candidate","professional","company","laboratory"])
   assert.match(fields,new RegExp('role *=== *"'+path+'"'));
  assert.match(fields,/student_college_registration_number/);
@@ -479,3 +483,16 @@ test("PVMC number is required for the veterinarian track, not a professional or
  assert.match(complete,/role==="veterinarian" && !String\(metadata\.pvmc_number/);
  assert.match(consult,/data\?\.pvmc_number\?\.trim\(\)/);
 });
+
+test("Customer appointments and calendar are scoped to the signed-in requester",()=>{
+ const workspace=read("app/dashboard/customer/page.tsx");
+ const appointments=read("app/dashboard/appointments/page.tsx");
+ const actions=read("app/dashboard/appointments/actions.ts");
+ assert.match(workspace,/account_status !== "active"/);
+ assert.match(workspace,/appointments\?view=customer/);
+ assert.match(appointments,/customerView \? query\.eq\("requester_id", identity\.userId\) : query/);
+ assert.match(appointments,/appointmentQuery\(\)\.order/);
+ assert.match(appointments,/appointmentQuery\(\)\.gte/);
+ assert.match(appointments,/!customerView && a\.veterinarian_user_id === identity\.userId/);
+ assert.match(actions,/customerView && action !== "cancel"/);
+});
```

### scripts/veterinary-credential.test.mjs

```diff
@@ -5,11 +5,13 @@ const read=(f)=>readFileSync(f,"utf8");
 
 test("Veterinary practitioner enrolment is explicitly selected, not auto-assigned",()=>{
  const registration=read("app/register/page.tsx");
- assert.match(registration,/Select your registration category above/);
+ assert.match(registration,/const choosingProvider = !selectedRole && params.path === "provider"/);
  assert.match(registration,/Registered Veterinarian \(DVM \/ PVMC\)/);
  assert.match(registration,/Veterinary Student \/ Job Seeker/);
  assert.match(registration,/Livestock \/ Allied Industry Professional/);
- assert.match(registration,/\: "";\s*return \(/);
+ assert.match(registration,/params\.role && isAllowedSelfRegistrationRole\(params\.role\)\s*\? params\.role\s*:\s*"";/);
+ assert.match(registration,/choosingProvider && <div/);
+ assert.match(registration,/\{selectedRole && <form/);
 });
 test("PVMC reviewer cannot approve credentials without source evidence",()=>{
  const guard=read("lib/veterinary-verification.ts");
```
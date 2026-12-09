import { notFound } from "next/navigation";
import Link from "next/link";
import CompanyPrintBody from "@/app/components/CompanyPrintBody";
import { requireCompanyPermission } from "../workspace";
import type { ManagementContact } from "@/lib/company-profile-editor";
export const dynamic="force-dynamic";

export default async function CompanyPrintPage({
  searchParams,
}:{searchParams:Promise<{company?:string;scope?:string;management?:string;contacts?:string;catalogue?:string}>}) {
  const params=await searchParams;
  const {supabase,workspace}=await requireCompanyPermission("company.view_private",params.company);
  const includePrivate=params.scope!=="public";
  const [company,presentation,contacts,leadership,products,services]=await Promise.all([
    supabase.from("companies").select("*").eq("id",workspace.company_id).maybeSingle(),
    supabase.from("company_profile_content").select("*").eq("company_id",workspace.company_id).maybeSingle(),
    includePrivate ? supabase.from("company_private_contacts").select("id,full_name,designation,department,office_phone,mobile_phone,email,reports_to,notes,is_active,is_public,public_email,public_office_phone,public_mobile_phone")
      .eq("company_id",workspace.company_id).order("sort_order") : Promise.resolve({data:[],error:null}),
    !includePrivate&&params.management!=="no"?supabase.from("public_company_leadership").select("id,full_name,designation,department,email,office_phone,mobile_phone").eq("company_id",workspace.company_id).order("sort_order"):Promise.resolve({data:[],error:null}),
    params.catalogue==="yes"?supabase.from("products").select("product_name,category").eq("company_id",workspace.company_id).eq("verification_status","approved").eq("is_published",true):Promise.resolve({data:[],error:null}),
    params.catalogue==="yes"&&includePrivate?supabase.from("company_service_offers").select("name,category_label").eq("company_id",workspace.company_id).eq("status","reviewed"):Promise.resolve({data:[],error:null}),
  ]);
  if(company.error||!company.data||presentation.error||contacts.error||leadership.error||products.error||services.error)notFound();
  return <div className="shell">
    <nav className="vc-company-print-controls vc-company-export-actions">
      <Link className="button button-secondary" href={"/dashboard/company?company="+encodeURIComponent(workspace.company_id)}>Back to company workspace</Link>
      <Link className="button button-secondary" href={"/dashboard/company/export?company="+encodeURIComponent(workspace.company_id)+"&scope="+(params.scope==="public"?"internal":"public")}>{params.scope==="public"?"Show confidential version":"Show public-only version"}</Link>
      <form method="get" className="vc-company-print-controls">
        <input type="hidden" name="company" value={workspace.company_id}/>
        <input type="hidden" name="scope" value={includePrivate?"internal":"public"}/>
        <label>Management <select name="management" defaultValue={params.management||"yes"}><option value="yes">Include</option><option value="no">Exclude</option></select></label>
        <label>Official contacts <select name="contacts" defaultValue={params.contacts||"yes"}><option value="yes">Include</option><option value="no">Exclude</option></select></label>
        <label>Catalogue <select name="catalogue" defaultValue={params.catalogue||"no"}><option value="no">Exclude</option><option value="yes">Include published products / reviewed internal services</option></select></label>
        <button type="submit" className="button button-secondary">Apply export options</button>
      </form>
    </nav>
    <CompanyPrintBody company={company.data} presentation={presentation.data}
      contacts={(contacts.data??[]) as ManagementContact[]}
      privateRecord={includePrivate} leadership={leadership.data??[]}
      showManagement={params.management!=="no"} showContacts={params.contacts!=="no"}
      catalogue={[...(products.data??[]).map(p=>({name:p.product_name,category:p.category})),...(services.data??[]).map(s=>({name:s.name,category:s.category_label}))]}/>
  </div>;
}

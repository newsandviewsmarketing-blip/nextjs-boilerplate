import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {requireAdminPermission} from "@/lib/admin";
import {createClient} from "@/lib/supabase/server";
import CompanyPrintBody from "@/app/components/CompanyPrintBody";
import type {ManagementContact} from "@/lib/company-profile-editor";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminCompanyPrintPage({
  params,searchParams,
}:{params:Promise<{id:string}>;searchParams:Promise<{scope?:string;management?:string;contacts?:string;catalogue?:string}>}) {
  const {id}=await params;
  if(!uuid.test(id))notFound();
  const identity=await requireAdminPermission("directories.manage","/admin/company-profile/"+id);
  if(!identity.roles.includes("super_admin"))redirect("/admin/directory");
  const query=await searchParams;
  const supabase=await createClient();
  const includePrivate=query.scope!=="public";
  const [company,presentation,contacts,leadership,products,services]=await Promise.all([
    supabase.from("companies").select("*").eq("id",id).maybeSingle(),
    supabase.from("company_profile_content").select("*").eq("company_id",id).maybeSingle(),
    includePrivate ? supabase.from("company_private_contacts").select("id,full_name,designation,department,office_phone,mobile_phone,email,reports_to,notes,is_active,is_public,public_email,public_office_phone,public_mobile_phone")
      .eq("company_id",id).order("sort_order") : Promise.resolve({data:[],error:null}),
    !includePrivate&&query.management!=="no"?supabase.from("public_company_leadership").select("id,full_name,designation,department,email,office_phone,mobile_phone").eq("company_id",id).order("sort_order"):Promise.resolve({data:[],error:null}),
    query.catalogue==="yes"?supabase.from("products").select("product_name,category").eq("company_id",id).eq("verification_status","approved").eq("is_published",true):Promise.resolve({data:[],error:null}),
    query.catalogue==="yes"&&includePrivate?supabase.from("company_service_offers").select("name,category_label").eq("company_id",id).eq("status","reviewed"):Promise.resolve({data:[],error:null}),
  ]);
  if(company.error||!company.data||presentation.error||contacts.error||leadership.error||products.error||services.error)notFound();
  return <div className="shell">
    <nav className="vc-company-print-controls vc-company-export-actions">
      <Link className="button button-secondary" href={"/admin/company-profile/"+id}>Back to admin company editor</Link>
      <Link className="button button-secondary" href={"/admin/company-profile/"+id+"/export?scope="+(query.scope==="public"?"internal":"public")}>{query.scope==="public"?"Show confidential version":"Show public-only version"}</Link>
      <form method="get" className="vc-company-print-controls">
        
        <input type="hidden" name="scope" value={includePrivate?"internal":"public"}/>
        <label>Management <select name="management" defaultValue={query.management||"yes"}><option value="yes">Include</option><option value="no">Exclude</option></select></label>
        <label>Official contacts <select name="contacts" defaultValue={query.contacts||"yes"}><option value="yes">Include</option><option value="no">Exclude</option></select></label>
        <label>Catalogue <select name="catalogue" defaultValue={query.catalogue||"no"}><option value="no">Exclude</option><option value="yes">Include published products / reviewed internal services</option></select></label>
        <button type="submit" className="button button-secondary">Apply export options</button>
      </form>
    </nav>
    <CompanyPrintBody company={company.data} presentation={presentation.data}
      contacts={(contacts.data??[]) as ManagementContact[]}
      privateRecord={includePrivate} leadership={leadership.data??[]}
      showManagement={query.management!=="no"} showContacts={query.contacts!=="no"}
      catalogue={[...(products.data??[]).map(p=>({name:p.product_name,category:p.category})),...(services.data??[]).map(s=>({name:s.name,category:s.category_label}))]}/>
  </div>;
}

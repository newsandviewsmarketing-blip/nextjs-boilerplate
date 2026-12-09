import "./company-workspace-tabs.css";
import CompanyCatalogueTable from "@/app/components/CompanyCatalogueTable";
import CompanyServiceOffers,{type ServiceOffer} from "@/app/components/CompanyServiceOffers";
import CompanyEditorAssignments,{type EditorTask} from "@/app/components/CompanyEditorAssignments";
import CompanyProfileSaveForm from "./CompanyProfileSaveForm";
import { companyBusinessNatures, parseCompanyBusinessBasics } from "@/lib/company-registration-segments";
import JobCompensationFields from "@/app/components/JobCompensationFields";
import Link from "next/link";
import CareerWorkspaceFrame from "@/app/components/CareerWorkspaceFrame";
import CompanyProfileFields from "@/app/components/CompanyProfileFields";
import type { ManagementContact } from "@/lib/company-profile-editor";
import FormMessage from "../../components/FormMessage";
import FormSubmitButton from "../../components/FormSubmitButton";
import MasterDataInput from "../../components/MasterDataInput";
import JobMasterChoice from "../../components/JobMasterChoice";
import PakistanLocationFields from "../../components/PakistanLocationFields";
import JobTerritoryFields from "../../admin/create/JobTerritoryFields";
import JobSubmissionReceipt from "../../components/JobSubmissionReceipt";
import {
  createJobAction,
  createProductAction,
  deletePendingJobAction,
  deletePendingProductAction,
  updateCompanyProfileAction,
  updateInquiryStatusAction,
} from "./actions";
import {
  getCurrentCompanyWorkspace,
  workspaceHasPermission,
} from "./workspace";

export const dynamic = "force-dynamic";

type CompanyProfileRow = {
  company_name: string;
  legal_name: string | null;
  trade_name: string | null;
  business_type: string | null;
  registration_number: string | null;
  owner_name: string | null;
  chief_executive_name: string | null;
  year_established: number | null;
  country: string | null;
  city: string | null;
  province: string | null;
  district: string | null;
  tehsil: string | null;
  address: string | null;
  description: string | null;
  short_description: string | null;
  website: string | null;
  contact_email: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  verification_status: string;
  rejection_reason: string | null;
};

type ProductRow = {
  id: string;
  slug: string;
  product_name: string;
  category: string;
  verification_status: string;
  rejection_reason: string | null;
  is_published: boolean;
  created_at: string;
};

type InquiryRow = {
  requested_quantity: number | null;
  delivery_city: string | null;
  delivery_address: string | null;
  id: string;
  product_id: string;
  inquiry_type: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string | null;
  organization: string | null;
  message: string;
  status: string;
  created_at: string;
};

type JobRow = {
  id: string;
  slug: string;
  title: string;
  sector: string | null;
  city: string | null;
  province: string | null;
  employment_type: string;
  coverage_display?: string | null;
  verification_status: string;
  is_published: boolean;
  created_at: string;
};

type ApplicationRow = {
  id: string;
  job_id: string;
  candidate_user_id: string;
  status: string;
  applied_at: string;
  cv_document_id?:string|null;
  cv_source?:string|null;
  cv_snapshot?:{full_name?:string;contact_email?:string;phone?:string;headline?:string;education?:string;experience?:string;skills?:string}|null;
};

function roleLabel(role: string) {
  return role
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function permissionLabel(permission: string) {
  return permission
    .replace("company.", "Company: ")
    .replace("products.", "Products: ")
    .replace("jobs.", "Jobs: ")
    .replace("applicants.", "Applicants: ")
    .replace("members.", "Members: ")
    .replace(/_/g, " ");
}

export default async function CompanyDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; submitted?: string; company?: string; tab?: string; view?: string }>;
}) {
  const params = await searchParams;
  const { identity, supabase, workspace, workspaces } = await getCurrentCompanyWorkspace(params.company);

  const canManageCompany = workspaceHasPermission(workspace, "company.manage");
  const canViewPrivateCompany = workspaceHasPermission(
    workspace,
    "company.view_private",
  );
  const canManageProducts = workspaceHasPermission(workspace, "products.manage");
  const canManageJobs = workspaceHasPermission(workspace, "jobs.manage");
  const canManageApplicants = workspaceHasPermission(
    workspace,
    "applicants.manage",
  );
  const canManageMembers = workspaceHasPermission(workspace, "members.manage");

  let company: CompanyProfileRow | null = null;
  let productRows: ProductRow[] = [];
  let inquiryRows: InquiryRow[] = [];
  let inventoryByProduct: Record<string,string> | undefined;
  let jobRows: JobRow[] = [];
  let applicationRows: ApplicationRow[] = [];
  // A failed query must not redirect to the same page or make an unavailable count look like zero.
  const unavailableSections = new Set<string>();
  let totalProducts=0, approvedProducts=0, totalInquiries=0, totalJobs=0, totalApplications=0;


  if ((canManageCompany || canViewPrivateCompany) && workspace.legacy_company_user_id) {
    const { data, error } = await supabase
      .from("company_profiles")
      .select(
        "company_name, legal_name, trade_name, business_type, registration_number, owner_name, chief_executive_name, year_established, country, province, district, tehsil, city, address, description, short_description, website, contact_email, logo_url, cover_image_url, verification_status, rejection_reason",
      )
      .eq("user_id", workspace.legacy_company_user_id)
      .maybeSingle();

    // Legacy review notes are optional. Canonical profile loading is independent.
    company = error ? null : data as CompanyProfileRow | null;
  }

  let canonicalCompany: Record<string, unknown> | null = null;
  let publicPresentation: Record<string, unknown> | null = null;
  let internalContacts: ManagementContact[] = [];
  let businessBasics: Record<string,unknown> = {};
  if (canManageCompany || canViewPrivateCompany) {
    const [canonicalResult, presentationResult, contactResult] = await Promise.all([
      supabase.from("companies").select("canonical_name,legal_name,trade_name,business_type,registration_number,public_email,public_phone,province,district,tehsil,city,address,website,google_maps_url,logo_url,cover_image_url,description").eq("id",workspace.company_id).maybeSingle(),
      supabase.from("company_profile_content").select("*").eq("company_id",workspace.company_id).maybeSingle(),
      supabase.from("company_private_contacts").select("id,full_name,designation,department,office_phone,mobile_phone,email,reports_to,notes,is_active,is_public,public_email,public_office_phone,public_mobile_phone")
        .eq("company_id",workspace.company_id).order("sort_order",{ascending:true}),
    ]);
    if (canonicalResult.error || !canonicalResult.data || presentationResult.error || contactResult.error) {
      unavailableSections.add("profile");
    }
    canonicalCompany = canonicalResult.data;
    publicPresentation = presentationResult.data;
    internalContacts = (contactResult.data ?? []) as ManagementContact[];
    if (canManageCompany && !unavailableSections.has("profile") && workspace.legacy_company_user_id && !publicPresentation?.business_classification) {
      const [registration, sectors, legacyRoles] = await Promise.all([
        supabase.from("registration_profile_details").select("category_details").eq("user_id",workspace.legacy_company_user_id).maybeSingle(),
        supabase.from("company_sectors").select("sector").eq("company_user_id",workspace.legacy_company_user_id),
        supabase.from("company_roles").select("role_type").eq("company_user_id",workspace.legacy_company_user_id).eq("is_active",true),
      ]);
      if (registration.error || sectors.error || legacyRoles.error) unavailableSections.add("profile");
      const detail = (registration.data?.category_details ?? {}) as Record<string,unknown>;
      const saved = publicPresentation?.business_classification;
      const normalize=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,"");
      const oldTypes=[...(legacyRoles.data??[]).map(row=>String(row.role_type)),...(typeof detail.company_type==="string"?[detail.company_type]:[])];
      const matchedTypes=companyBusinessNatures.filter(type=>oldTypes.some(old=>normalize(old)===normalize(type)));
      const registrationTypes=Array.isArray(detail.company_types)?detail.company_types.filter(type=>typeof type==="string"&&companyBusinessNatures.some(nature=>nature===type)):[];
      businessBasics = {business_type:canonicalCompany?.business_type ?? "",industry_sectors:detail.industry_sectors ?? (sectors.data??[]).map(row=>row.sector),company_types:registrationTypes.length?registrationTypes:matchedTypes,company_business_basics:detail.company_business_basics,...(saved && typeof saved==="object" && !Array.isArray(saved) ? saved : {})};
    } else if (canManageCompany) {
      const saved=publicPresentation?.business_classification;
      businessBasics={business_type:canonicalCompany?.business_type??"",...(saved && typeof saved==="object" && !Array.isArray(saved)?saved:{})};
    }
  }

  const rawBusinessBasics=businessBasics.company_business_basics;
  const companySectorBasics=typeof rawBusinessBasics==="string"?parseCompanyBusinessBasics(rawBusinessBasics):Array.isArray(rawBusinessBasics)?parseCompanyBusinessBasics(JSON.stringify(rawBusinessBasics)):null;
  const profileSectors=companySectorBasics?.map(row=>row.sector)??[];
  const profileCategories=Array.from(new Set(companySectorBasics?.flatMap(row=>row.categories)??[]));

  if (canManageProducts) {
    const [{ data: products, error: productsError, count: productCount }, { data: inquiries, error: inquiriesError, count: inquiryCount }, {count:approvedCount,error:approvedError}] =
      await Promise.all([
        supabase
          .from("products")
          .select(
            "id, slug, product_name, category, verification_status, rejection_reason, is_published, created_at", {count:"exact"},
          )
          .eq("company_id", workspace.company_id)
          .order("created_at", { ascending: false }),
        supabase
          .from("product_inquiries")
          .select(
            "id, product_id, inquiry_type, contact_name, contact_email, contact_phone, organization, message, status, created_at, requested_quantity, delivery_city, delivery_address", {count:"exact"},
          )
          .eq("company_id", workspace.company_id)
          .order("created_at", { ascending: false }),
        supabase.from("products").select("id",{count:"exact",head:true}).eq("company_id", workspace.company_id).eq("verification_status","approved"),
      ]);

    if (productsError || approvedError) unavailableSections.add("products");
    if (inquiriesError) unavailableSections.add("inquiries");
    totalProducts=productCount??products?.length??0;
    approvedProducts=approvedCount??0;
    totalInquiries=inquiryCount??inquiries?.length??0;
    productRows = (products ?? []) as ProductRow[];
    inquiryRows = (inquiries ?? []) as InquiryRow[];
    if(params.tab==="products"&&!unavailableSections.has("products")){
      const {data:stockRows,error:stockError}=await supabase.from("company_product_inventory").select("product_id,quantity,stock_unit").eq("company_id",workspace.company_id);
      if(stockError)unavailableSections.add("inventory");
      else inventoryByProduct=Object.fromEntries((stockRows??[]).map(row=>[row.product_id,`${row.quantity} ${row.stock_unit}`]));
    }
  }

  if (canManageJobs) {
    const { data, error,count } = await supabase
      .from("jobs")
      .select(
        "id, slug, title, sector, city, province, employment_type, verification_status, is_published, created_at", {count:"exact"},
      )
      .eq("company_id", workspace.company_id)
      .order("created_at", { ascending: false });

    if (error) unavailableSections.add("jobs");

    totalJobs=count??data?.length??0;
    jobRows = (data ?? []) as JobRow[];
    if (jobRows.length) {
      const {data: locationRows} = await supabase.from("job_coverage")
        .select("job_id,display_text").in("job_id",jobRows.map(job=>job.id));
      const descriptions = new Map((locationRows ?? []).map(x=>[x.job_id,x.display_text]));
      jobRows = jobRows.map(job=>({...job,coverage_display:descriptions.get(job.id)??null}));
    }
  }

  if (canManageApplicants) {
    const { data: scopedJobs, error: scopedJobsError } = await supabase.from("jobs").select("id").eq("company_id", workspace.company_id);
    if (scopedJobsError) unavailableSections.add("applications");
    const scopedJobIds = (scopedJobs ?? []).map(job => job.id);
    if (scopedJobIds.length > 0) {
    const { data, error,count } = await supabase
      .from("job_applications")
      .select("id, job_id, candidate_user_id, status, applied_at, cv_document_id, cv_source, cv_snapshot",{count:"exact"})
      .in("job_id", scopedJobIds)
      .order("applied_at", { ascending: false })
      .limit(25);

    if (error) unavailableSections.add("applications");

    totalApplications=count??data?.length??0;
    applicationRows = (data ?? []) as ApplicationRow[];
    }
  }

  const productMap = new Map(
    productRows.map((product) => [product.id, product]),
  );
  const {data:submittedJob} = canManageJobs && params.submitted
    ? await supabase.from("jobs").select("id,title,sector,description,company_id,city,province,employment_type,minimum_qualification,minimum_experience,deadline,verification_status")
       .eq("id",params.submitted).eq("company_id",workspace.company_id).eq("verification_status","pending").maybeSingle()
    : {data:null};
  const {data:submittedCoverage}=submittedJob
    ? await supabase.from("job_coverage").select("display_text").eq("job_id",submittedJob.id).maybeSingle()
    : {data:null};
  const jobMap = new Map(jobRows.map((job) => [job.id, job]));
  const approved = workspace.company_verification_status === "approved";
  const displayName = workspace.canonical_name;
  const grantedPermissions = workspace.permissions ?? [];
  const hasOperationalAccess =
    canManageCompany ||
    canManageProducts ||
    canManageJobs ||
    canManageApplicants ||
    canManageMembers;

  const assignmentAccess=canManageCompany&&canManageMembers ? await supabase.rpc("can_assign_company_editor",{p_company:workspace.company_id}) : null;
  const canAssign=assignmentAccess?.data===true;
  const assignments=canAssign&&params.tab==="editor" ? await supabase.from("company_editor_assignments").select("id,company_id,assignee_id,section,title,draft,status,review_note,updated_at,target_product_id,target_service_id").eq("company_id",workspace.company_id).order("updated_at",{ascending:false}).limit(100) : null;
  const services=canAssign&&["services","editor"].includes(params.tab??"")?await supabase.from("company_service_offers").select("id,name,category_label,description,coverage,status,review_note").eq("company_id",workspace.company_id).order("updated_at",{ascending:false}).limit(100):null;
  const tabs = [{id:"overview",label:"Overview",allowed:true},{id:"profile",label:"Company profile",allowed:canManageCompany},{id:"products",label:"Products",allowed:canManageProducts},{id:"jobs",label:"Jobs",allowed:canManageJobs},{id:"inquiries",label:"Inquiries",allowed:canManageProducts},{id:"applications",label:"Applicants",allowed:canManageApplicants},{id:"services",label:"Services",allowed:canAssign},{id:"editor",label:"Editorial assignments",allowed:canAssign},{id:"team",label:"Team & access",allowed:canManageMembers}].filter(t=>t.allowed);
  const activeTab = tabs.some(t=>t.id===params.tab) ? params.tab : "overview";
  const tabHref=(tab:string,view?:string)=>`/dashboard/company?${new URLSearchParams({company:workspace.company_id,tab,...(view?{view}:{})}).toString()}`;
  const addView=params.view==="add";
  return (
    <CareerWorkspaceFrame
      active="company" module="company"
      name={displayName}
      headline={[roleLabel(workspace.member_role),workspace.designation].filter(Boolean).join(" · ")}
      photoUrl={typeof canonicalCompany?.logo_url==="string"?canonicalCompany.logo_url:null}
      verificationStatus={workspace.company_verification_status}
      title="Manage your company workspace."
      description="An approved organization has its own profile, jobs, products and team permissions. Your personal account stays separate.">
       <div className="vcx-company-body">
          <FormMessage {...params} />
          {unavailableSections.size>0 && <div role="alert" className="setup-notice"><h2>Some company data is unavailable</h2><p>Unavailable sections: {Array.from(unavailableSections).join(", ")}. Existing records have not been changed. Retry after the database connection or migrations are verified.</p><Link href={tabHref(activeTab??"overview")}>Retry this section</Link></div>}
          {assignmentAccess?.error&&<div role="alert" className="setup-notice"><h2>Services and editorial assignments unavailable</h2><p>The database dependency could not be verified. Other company sections remain available. Contact VetConnect support.</p></div>}
           {workspaces.length>1&&<div className="management-links"><strong>Current company: {workspace.canonical_name}</strong><Link className="button button-secondary" href="/dashboard/company/select">Switch company</Link></div>}
          {submittedJob && <JobSubmissionReceipt closeHref={tabHref("jobs")}
            job={{id:submittedJob.id,title:submittedJob.title,sector:submittedJob.sector,
              company:workspace.canonical_name,description:submittedJob.description,
              employment_type:submittedJob.employment_type,minimum_qualification:submittedJob.minimum_qualification,
              minimum_experience:submittedJob.minimum_experience,deadline:submittedJob.deadline,
              location:submittedCoverage?.display_text ?? submittedJob.city ?? submittedJob.province ?? "Not specified",
              verification_status:submittedJob.verification_status}}/>}

          {activeTab==="team" && <div className="backend-form-card">
            <div className="section-heading">
              <span className="section-kicker">WORKSPACE ACCESS</span>
              <h2>{roleLabel(workspace.member_role)}</h2>
              <p>
                Access is controlled by the approved company membership and
                server-side database permissions.
              </p>
            </div>
            <div className="management-links">
              {workspace.member_role === "owner" ? (
                <span className="status-pill">Owner access</span>
              ) : grantedPermissions.length > 0 ? (
                grantedPermissions.map((permission) => (
                  <span className="status-pill" key={permission}>
                    {permissionLabel(permission)}
                  </span>
                ))
              ) : (
                <span className="status-pill">No operational permissions</span>
              )}
            </div>
          </div>}

          {!approved && (
            <div className="setup-notice">
              <h2>Company approval is required.</h2>
              <p>
                Product and job submissions remain unavailable until the
                canonical company record is approved by VetConnect.
              </p>
              {company?.rejection_reason && (
                <p>
                  <b>Review note:</b> {company.rejection_reason}
                </p>
              )}
            </div>
          )}

          {!hasOperationalAccess && (
            <div className="setup-notice">
              <h2>Workspace access is limited.</h2>
              <p>
                Your company membership is active, but no management permission
                has been assigned to this account.
              </p>
            </div>
          )}

          <nav className="vc-company-tabs" aria-label="Company workspace sections">
            {tabs.map(tab=><Link key={tab.id} href={tabHref(tab.id)} aria-current={activeTab===tab.id?"page":undefined}>{tab.label}</Link>)}
          </nav>
          {activeTab==="overview" && <div className="vc-company-overview">
            <div className="backend-form-card"><div className="section-heading"><span className="section-kicker">COMPANY OVERVIEW</span><h2>Workspace summary</h2><p>Review your company activity and open the relevant section to manage it.</p></div></div>

<div className="vc-company-metrics" aria-label="Company activity totals">
            {canManageProducts&&<>
              <Link className="vc-company-kpi" href={tabHref("products")}><span>Total products</span><strong>{unavailableSections.has("products")?"Unavailable":totalProducts.toLocaleString("en-PK")}</strong><small>Product catalogue</small></Link>
              <Link className="vc-company-kpi" href={tabHref("products")}><span>Approved products</span><strong>{unavailableSections.has("products")?"Unavailable":approvedProducts.toLocaleString("en-PK")}</strong><small>Approved for listing</small></Link>
              <Link className="vc-company-kpi" href={tabHref("inquiries")}><span>Customer inquiries</span><strong>{unavailableSections.has("inquiries")?"Unavailable":totalInquiries.toLocaleString("en-PK")}</strong><small>All information requests</small></Link>
            </>}
            {canManageJobs&&<Link className="vc-company-kpi" href={tabHref("jobs")}><span>Job postings</span><strong>{unavailableSections.has("jobs")?"Unavailable":totalJobs.toLocaleString("en-PK")}</strong><small>Recruitment activity</small></Link>}
            {canManageApplicants&&<Link className="vc-company-kpi" href={tabHref("applications")}><span>Applications</span><strong>{unavailableSections.has("applications")?"Unavailable":totalApplications.toLocaleString("en-PK")}</strong><small>Company job applicants</small></Link>}
            {canManageCompany&&<Link className="vc-company-kpi" href={tabHref("profile")}><span>Company review</span><strong className="vc-company-kpi-status">{roleLabel(workspace.company_verification_status)}</strong><small>Organization verification</small></Link>}
          </div>
          {canManageProducts&&!unavailableSections.has("products")&&totalProducts>0&&<section className="backend-form-card vc-company-approval-summary" aria-label="Product approval summary">
            <h2>Product approvals</h2><p>{unavailableSections.has("products")?"Unavailable":approvedProducts.toLocaleString("en-PK")} of {unavailableSections.has("products")?"Unavailable":totalProducts.toLocaleString("en-PK")} approved</p>
            <progress value={Math.min(approvedProducts,totalProducts)} max={totalProducts} aria-label="Approved products out of total products"/>
            <small>Approval is separate from publication.</small>
          </section>}
          <div className="backend-form-card"><div className="section-heading"><h2>Quick actions</h2></div><div className="management-links">
            {canManageCompany&&<Link className="button button-secondary" href={tabHref("profile")}>Edit company profile</Link>}
            {canManageProducts&&approved&&<Link className="button button-secondary" href={tabHref("products","add")}>Add product</Link>}
            {canManageJobs&&approved&&<Link className="button button-secondary" href={tabHref("jobs","add")}>Post job</Link>}
            {canManageProducts&&<Link className="button button-secondary" href={tabHref("inquiries")}>Review inquiries</Link>}
          </div></div>
          <div className="backend-form-card"><div className="section-heading"><h2>Recent activity</h2></div><div className="management-list">
            {canManageProducts&&productRows.slice(0,3).map(p=><article key={p.id}><div><h3>{p.product_name}</h3><p>Product · {p.verification_status}</p></div><Link href={tabHref("products")}>View products</Link></article>)}
            {canManageJobs&&jobRows.slice(0,3).map(j=><article key={j.id}><div><h3>{j.title}</h3><p>Job · {j.verification_status}</p></div><Link href={tabHref("jobs")}>View jobs</Link></article>)}
            {canManageProducts&&inquiryRows.slice(0,3).map(i=><article key={i.id}><div><h3>{productMap.get(i.product_id)?.product_name||"Product inquiry"}</h3><p>Inquiry · {i.status}</p></div><Link href={tabHref("inquiries")}>Review</Link></article>)}
            {productRows.length===0&&jobRows.length===0&&inquiryRows.length===0&&<p>No recent product, job or inquiry activity.</p>}
          </div></div>
          </div>}
          {activeTab==="profile" && canManageCompany && !unavailableSections.has("profile") && (
            <div id="company-details" className="backend-form-card vc-review-target">
              <CompanyProfileSaveForm key={workspace.company_id} action={updateCompanyProfileAction} companyId={workspace.company_id}>
                <CompanyProfileFields mode="company-edit"
                  initial={{...(canonicalCompany ?? {}),
                    company_name:canonicalCompany?.canonical_name ?? workspace.canonical_name,
                    contact_email:canonicalCompany?.public_email ?? "",
                    year_established:publicPresentation?.year_established ?? ""}}
                  presentation={publicPresentation}
                  businessBasics={businessBasics}
                  contacts={internalContacts}/>
                <div className="vc-company-export-actions">
                  <Link className="button button-secondary" href={"/dashboard/company/export?company="+encodeURIComponent(workspace.company_id)}>Internal PDF / print profile</Link>
                </div>
              </CompanyProfileSaveForm>
            </div>
          )}

          {activeTab==="products" && canManageProducts && !unavailableSections.has("products") && (
            <div className="vc-company-tab-stack">
              <div className="management-links"><Link className="button button-secondary" href={tabHref("products")}>My products</Link>{approved&&<Link className="button button-secondary" href={tabHref("products","add")}>Add product</Link>}</div>
              {addView && approved ? <form className="backend-form-card" action={createProductAction}><input type="hidden" name="company_id" value={workspace.company_id} />
                <div className="section-heading">
                  <span className="section-kicker">PRODUCT SUBMISSION</span>
                  <h2>Add a structured product.</h2>
                  <p>Every submission stays pending until administrator approval.</p>
                  {profileSectors.length>0&&<p className="form-help">Company profile sectors: {profileSectors.join(", ")}. Choose the applicable product sector below.</p>}
                  {profileCategories.length>0&&<p className="form-help">Company profile categories: {profileCategories.join(", ")}. Product categories retain their independent master reference.</p>}
                </div>
                <fieldset disabled={!approved}>
                  <div className="form-grid">
                    <div><label htmlFor="product_name">Product name</label><input id="product_name" name="product_name" required /></div>
                    <MasterDataInput category="product_category" name="category" label="Category" required allowCustom={false} />
                    <div><label htmlFor="brand_name">Brand</label><input id="brand_name" name="brand_name" /></div>
                    <div><label htmlFor="generic_name">Generic name</label><input id="generic_name" name="generic_name" /></div>
                    <div><label htmlFor="product_code">Product code / SKU</label><input id="product_code" name="product_code" /></div>
                    <div><label htmlFor="subclass">Product subclass</label><input id="subclass" name="subclass" placeholder="Live vaccine, feed additive..." /></div>
                    <div><label htmlFor="therapeutic_class">Therapeutic / functional class</label><input id="therapeutic_class" name="therapeutic_class" /></div>
                    <MasterDataInput category="veterinary_sector" name="sectors" label="Primary sector" />
                    <div><label htmlFor="species">Species</label><input id="species" name="species" placeholder="Chicken, cattle, buffalo" /></div>
                    <div><label htmlFor="production_systems">Production systems</label><input id="production_systems" name="production_systems" placeholder="Broiler, layer, breeder" /></div>
                    <div><label htmlFor="use_areas">Disease / use areas</label><input id="use_areas" name="use_areas" placeholder="Respiratory disease, gut health" /></div>
                    <MasterDataInput category="administration_route" name="routes" label="Administration route" />
                    <MasterDataInput category="product_dosage_form" name="dosage_form" label="Dosage / product form" />
                    <div><label htmlFor="strength">Strength</label><input id="strength" name="strength" /></div>
                    <MasterDataInput category="product_presentation" name="presentation" label="Presentation" />
                    <MasterDataInput category="product_packaging" name="packaging_type" label="Packaging type" />
                    <div><label htmlFor="pack_size_value">Pack size value</label><input id="pack_size_value" name="pack_size_value" placeholder="100 / 500 / 1000" /></div>
                    <MasterDataInput category="product_packaging" name="pack_size_unit" label="Pack size unit" />
                    <MasterDataInput category="vaccine_type" name="vaccine_type" label="Vaccine type (if applicable)" />
                    <div><label htmlFor="concentration_value">Concentration</label><input id="concentration_value" name="concentration_value" placeholder="10 / 20 / 100" /></div>
                    <MasterDataInput category="concentration_unit" name="concentration_unit" label="Concentration unit" />
                    <MasterDataInput category="administration_route" name="administration_route" label="Administration route" />
                    <div><label htmlFor="pack_sizes">Pack sizes</label><input id="pack_sizes" name="pack_sizes" placeholder="100 ml, 500 ml" /></div>
                    <div className="form-span-2"><label htmlFor="composition">Composition</label><textarea id="composition" name="composition" /></div>
                    <div className="form-span-2"><label htmlFor="indications">Indications / intended use</label><textarea id="indications" name="indications" /></div>
                    <div className="form-span-2"><label htmlFor="precautions">Precautions</label><textarea id="precautions" name="precautions" /></div>
                    <div><label htmlFor="contraindications">Contraindications</label><textarea id="contraindications" name="contraindications" /></div>
                    <div><label htmlFor="warnings">Warnings</label><textarea id="warnings" name="warnings" /></div>
                    <div><label htmlFor="meat_withdrawal">Meat withdrawal</label><input id="meat_withdrawal" name="meat_withdrawal" /></div>
                    <div><label htmlFor="milk_withdrawal">Milk withdrawal</label><input id="milk_withdrawal" name="milk_withdrawal" /></div>
                    <div><label htmlFor="egg_withdrawal">Egg withdrawal</label><input id="egg_withdrawal" name="egg_withdrawal" /></div>
                    <div className="form-span-2"><label htmlFor="description">Public description</label><textarea id="description" name="description" required /></div>
                    <div className="form-span-2"><label htmlFor="storage_instructions">Storage instructions</label><input id="storage_instructions" name="storage_instructions" /></div>
                    <div><label htmlFor="temperature_range">Temperature range</label><input id="temperature_range" name="temperature_range" /></div>
                    <div><label htmlFor="shelf_life">Shelf life</label><input id="shelf_life" name="shelf_life" /></div>
                    <div><label htmlFor="country_of_origin">Country of origin</label><input id="country_of_origin" name="country_of_origin" /></div>
                    <label className="checkbox-line"><input type="checkbox" name="cold_chain" /> Cold chain required</label>
                    <div><label htmlFor="regulatory_number">Regulatory reference</label><input id="regulatory_number" name="regulatory_number" /></div>
                    <div><label htmlFor="availability">Availability</label><input id="availability" name="availability" placeholder="In stock / contact company" /></div>
                    <div className="form-span-2"><label htmlFor="image_url">Public image URL</label><input id="image_url" name="image_url" type="url" placeholder="https://..." /></div>
                  </div>
                  <FormSubmitButton pendingLabel="Submitting product...">Submit for approval</FormSubmitButton>
                </fieldset>
              </form> : <div className="backend-form-card product-management">
                <div className="section-heading">
                  <span id="company-products" className="section-kicker vc-review-target">MY PRODUCTS</span>
                  <h2>Approval status.</h2>
                </div>
                <CompanyCatalogueTable rows={productRows} companyId={workspace.company_id} mode="company" inventory={inventoryByProduct} extraActions={Object.fromEntries(productRows.filter(product=>product.verification_status!=="approved").map(product=>[product.id,<form key={product.id} action={deletePendingProductAction}><input type="hidden" name="company_id" value={workspace.company_id} /><input type="hidden" name="product_id" value={product.id}/><button className="text-button" type="submit">Remove</button></form>]))}/>
              </div>}
            </div>
          )}

          {activeTab==="jobs" && canManageJobs && !unavailableSections.has("jobs") && (
            <div className="vc-company-tab-stack">
              <div className="management-links"><Link className="button button-secondary" href={tabHref("jobs")}>My jobs</Link>{approved&&<Link className="button button-secondary" href={tabHref("jobs","add")}>Post job</Link>}</div>
              {addView && approved ? <form className="backend-form-card" action={createJobAction}><input type="hidden" name="company_id" value={workspace.company_id} />
                <div className="section-heading">
                  <span className="section-kicker">JOB POSTING</span>
                  <h2>Publish a structured opportunity.</h2>
                  <p>Every vacancy remains pending until administrator approval.</p>
                  {profileSectors.length>0&&<p className="form-help">Company profile sectors: {profileSectors.join(", ")}. Choose the applicable recruitment sector; the job master remains independently reviewed.</p>}
                </div>
                <fieldset disabled={!approved}>
                  <div className="form-grid">
                    <div><label htmlFor="title">Job title</label><input id="title" name="title" required /></div>
                    <JobCompensationFields/><MasterDataInput category="employment_type" name="employment_type" label="Employment type" defaultValue="" allowCustom />
                    <JobMasterChoice category="job_sector" name="job_sector" label="Job sector" />
                    <JobTerritoryFields />
                    <JobMasterChoice category="job_qualification" name="minimum_qualification" label="Minimum qualification" />
                    <div><label htmlFor="minimum_experience">Minimum experience</label><input id="minimum_experience" name="minimum_experience" type="number" min="0" /></div>
                    <div><label htmlFor="deadline">Application deadline</label><input id="deadline" name="deadline" type="date" /></div>
                    <div className="form-span-2"><label htmlFor="job_description">Job description and requirements</label><textarea id="job_description" name="job_description" required /></div>
                  </div>
                  <div className="form-span-2"><label htmlFor="company_job_ad_image">Original job advertisement image (optional)</label>
     <input id="company_job_ad_image" name="job_ad_image" type="file" accept="image/jpeg,image/png,image/webp" />
     <p className="form-help">JPG, PNG or WebP up to 5 MB. Visible to the public only after approval.</p>
   </div>
   <FormSubmitButton pendingLabel="Submitting job...">Submit for approval</FormSubmitButton>
                </fieldset>
              </form> : <div className="backend-form-card product-management">
                <div className="section-heading"><span id="company-jobs" className="section-kicker vc-review-target">MY JOBS</span><h2>Recruitment status.</h2></div>
                {jobRows.length === 0 ? (
                  <div className="empty-state"><p>No jobs submitted yet.</p></div>
                ) : (
                  <div className="management-list">
                    {jobRows.map((job) => (
                      <article key={job.id}>
                        <div>
                          <span className={`status-pill status-${job.verification_status}`}>{job.verification_status}</span>
                          <h3>{job.title}</h3>
                          <p>{job.sector || "Animal health"} · {job.coverage_display || job.city || job.province || "Location not specified"} · {job.employment_type}</p>
                        </div>
                        {job.verification_status === "approved" ? (
                          <Link href={`/jobs/${job.slug}`}>View listing</Link>
                        ) : (
                          <form action={deletePendingJobAction}><input type="hidden" name="company_id" value={workspace.company_id} />
                            <input type="hidden" name="job_id" value={job.id} />
                            <button className="text-button" type="submit">Remove</button>
                          </form>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>}
            </div>
          )}

          {activeTab==="inquiries" && canManageProducts && !unavailableSections.has("inquiries") && (
            <div className="backend-form-card inquiry-panel">
              <div className="section-heading">
                <span className="section-kicker">CUSTOMER REQUESTS</span>
                <h2>Product inquiries and quotations.</h2>
              </div>
              {inquiryRows.length === 0 ? (
                <div className="empty-state"><p>No product inquiries yet.</p></div>
              ) : (
                <div className="inquiry-grid">
                  {inquiryRows.map((inquiry) => (
                    <article key={inquiry.id}>
                      <div className="review-header">
                        <div>
                          <span className="module-tag">{inquiry.inquiry_type}</span>
                          <h3>{productMap.get(inquiry.product_id)?.product_name || "Product inquiry"}</h3>
                        </div>
                        <span className="status-pill">{inquiry.status}</span>
                      </div>
                      <p><b>{inquiry.contact_name}</b> · {inquiry.contact_email}</p>
                      {inquiry.contact_phone && <p>{inquiry.contact_phone}</p>}
                      {inquiry.organization && <p>{inquiry.organization}</p>}
                      {inquiry.requested_quantity !== null && <p>Requested quantity {inquiry.requested_quantity}</p>}
                      {inquiry.delivery_city && <p>Delivery city {inquiry.delivery_city}</p>}
                      {inquiry.delivery_address && <p>Dispatch address {inquiry.delivery_address}</p>}
                      <p>{inquiry.message}</p>
                      <form className="inline-status-form" action={updateInquiryStatusAction}><input type="hidden" name="company_id" value={workspace.company_id} />
                        <input type="hidden" name="inquiry_id" value={inquiry.id} />
                        <select name="status" defaultValue={inquiry.status === "new" ? "reviewing" : inquiry.status}>
                          <option value="reviewing">Reviewing</option>
                          <option value="responded">Responded</option>
                          <option value="closed">Closed</option>
                        </select>
                        <button className="button button-secondary" type="submit">Update</button>
                      </form>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab==="applications" && canManageApplicants && !unavailableSections.has("applications") && (
            <div className="backend-form-card product-management">
              <div className="section-heading">
                <span id="company-applications" className="section-kicker vc-review-target">APPLICANTS</span>
                <h2>Recent applications.</h2>
                <p>
                  Applicant visibility is enforced by the canonical
                  applicants.manage permission. Status-changing controls are not
                  exposed here because the current database policy only grants
                  employer-side read access.
                </p>
              </div>
              {applicationRows.length === 0 ? (
                <div className="empty-state"><p>No applications are available yet.</p></div>
              ) : (
                <div className="management-list">
                  {applicationRows.map((application) => (
                    <article key={application.id}>
                      <div>
                        <span className="status-pill">{application.status}</span>
                        <h3>{jobMap.get(application.job_id)?.title || "Job application"}</h3>
                        <p>Candidate reference: {application.candidate_user_id}</p>
                        <small>Applied {new Date(application.applied_at).toLocaleDateString("en-PK")}</small>
                        {application.cv_document_id&&<p><a href={"/api/career/documents/"+application.cv_document_id}
                          target="_blank" rel="noopener noreferrer">View candidate-submitted CV ↗</a></p>}
                        {application.cv_source==="profile_cv" && application.cv_snapshot&&
                          <details><summary>View submitted profile CV</summary>
                            <p><strong>{application.cv_snapshot.full_name}</strong> · {application.cv_snapshot.headline}</p>
                            <p>{[application.cv_snapshot.contact_email,application.cv_snapshot.phone].filter(Boolean).join(" · ")}</p>
                            <p className="cv-preserve-lines">{application.cv_snapshot.education}</p>
                            <p className="cv-preserve-lines">{application.cv_snapshot.experience}</p>
                            <p className="cv-preserve-lines">{application.cv_snapshot.skills}</p>
                          </details>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}


          {activeTab==="services"&&canAssign&&(services?.error?<p role="alert">Services unavailable. Please retry.</p>:<CompanyServiceOffers companyId={workspace.company_id} rows={(services?.data??[]) as ServiceOffer[]}/>)}
          {activeTab==="editor"&&canAssign&&(assignments?.error?<p role="alert">Assignments unavailable. Please retry.</p>:<CompanyEditorAssignments tasks={(assignments?.data??[]) as EditorTask[]} companyId={workspace.company_id} userId={identity.userId} canAssign products={productRows.map(p=>({id:p.id,label:p.product_name}))} services={(services?.data??[]).map(s=>({id:s.id,label:s.name}))}/>)}
          <div className="management-links"><Link href="/dashboard/company-editor">My assigned editorial work</Link></div>
          {activeTab==="team" && canManageMembers && (
            <div className="backend-form-card">
              <div className="section-heading">
                <span id="company-team" className="section-kicker vc-review-target">TEAM ACCESS</span>
                <h2>Company member management is enabled.</h2>
                <p>
                  The database already protects member invitations and permission
                  changes. A dedicated team-management screen can be added without
                  changing the company security model.
                </p>
              </div>
            </div>
          )}

       </div>
    </CareerWorkspaceFrame>
  );
}

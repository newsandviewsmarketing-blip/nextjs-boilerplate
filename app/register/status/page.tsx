import { redirect } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export default async function RegistrationStatusPage({searchParams}:{searchParams:Promise<{notice?:string}>}) {
  const {notice}=await searchParams;
  const supabase=await createClient();
  const {data:auth}=await supabase.auth.getUser();
  if(!auth.user) redirect("/login?next=/register/status");
  const [{data:gate,error},{data:profile}] = await Promise.all([
    supabase.from("registration_completion_gate").select("completed_at,review_status,review_note,submitted_at,registration_intent").eq("user_id",auth.user.id).maybeSingle(),
    supabase.from("profiles").select("primary_role").eq("id",auth.user.id).maybeSingle()
  ]);
  const isCompany=profile?.primary_role==="company";
  const target=isCompany ? gate?.registration_intent==="clinic" ? "/dashboard/clinics" : "/dashboard/company" : profile?.primary_role==="laboratory" ? "/dashboard/laboratory" : "/dashboard";
  if(error||!gate) return <main><SiteHeader/><section className="auth-section"><div className="shell"><h1>Registration status temporarily unavailable</h1><p>Try again later. Your account will not be registered again by this page.</p><a href="/dashboard">Return to dashboard</a></div></section><SiteFooter/></main>;
  if(gate.review_status==="approved") redirect(target);
  if(!gate.completed_at||!gate.submitted_at) redirect("/register/complete");
  const rejected=gate.review_status==="rejected";
  return <main><SiteHeader/><section className="auth-section"><div className="shell"><div className="backend-form-card vc-register-specific">
    <div className="section-heading"><span className="section-kicker">REGISTRATION STATUS</span><h1>{rejected?"Action needed on your application":isCompany?"Your company registration is under review":"Your application is under review"}</h1>
      <p>{rejected?"An administrator returned your application with a note. Update the requested information and resubmit.":isCompany?"Your company details and supporting documents are saved privately. The company management workspace will unlock only after approval and membership activation. You do not need to register the same company again.":"Your documents were submitted privately. They will not appear publicly until an administrator approves the registration."}</p>
    </div>
    {notice==="accepted"&&<p className="form-help">Your receipt was accepted by the email provider. Delivery is not yet confirmed.</p>}
    {notice&&notice!=="accepted"&&<p className="form-help">Your application is saved. An email receipt could not be confirmed; check your application here.</p>}
    {rejected&&gate.review_note&&<div className="form-message form-message-error"><strong>Administrator note</strong><p>{gate.review_note}</p></div>}
    {gate.submitted_at&&<p className="form-help">Last submitted {new Date(gate.submitted_at).toLocaleString()}.</p>}
    {rejected?<a className="button button-primary button-full" href="/register/complete">Update documents and resubmit</a>:<p className="form-help">Check this page for the latest review status. Email notices are subject to successful delivery. You can safely sign out and return later with this email account.</p>}
    {!isCompany&&<p><a className="button button-primary" href="/career">Prepare your CV and job preferences while you wait</a></p>}
    <p className="center-note"><a href="/login">Return to sign in</a></p>
  </div></div></section><SiteFooter/></main>;
}

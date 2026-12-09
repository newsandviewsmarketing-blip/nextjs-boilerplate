import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import CompanyEditorAssignments,{type EditorTask} from "@/app/components/CompanyEditorAssignments";
export const dynamic="force-dynamic";
export default async function AssignedCompanyEditorPage(){
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login?next=/dashboard/company-editor");
 const {data,error}=await db.from("company_editor_assignments").select("id,company_id,assignee_id,section,title,draft,status,review_note,updated_at,target_product_id,target_service_id").eq("assignee_id",user.id).order("updated_at",{ascending:false}).limit(100);
 return <main className="section"><div className="shell"><Link href="/dashboard">Back to dashboard</Link><h1>My company editorial assignments</h1>{error?<p role="alert">Assignments could not be loaded. Please retry.</p>:<CompanyEditorAssignments tasks={(data??[]) as EditorTask[]} userId={user.id}/>}</div></main>;
}

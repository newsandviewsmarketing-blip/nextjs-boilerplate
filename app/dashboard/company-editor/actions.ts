"use server";
import {createClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";
const sections=["profile","products","services","guide","categories"];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const v=(f:FormData,k:string)=>String(f.get(k)??"").trim();
export async function companyEditorTaskAction(form:FormData):Promise<{ok:boolean;message:string}>{
 const db=await createClient();const {data:{user}}=await db.auth.getUser();
 if(!user)return {ok:false,message:"Sign in to continue."};
 const operation=v(form,"operation"),id=v(form,"task_id"),company=v(form,"company_id");
 let error;
 if(operation==="assign"){
  const assignee=v(form,"assignee_id"),section=v(form,"section"),title=v(form,"title");
  if(!uuid.test(company)||!uuid.test(assignee)||!sections.includes(section)||!title||title.length>180)return {ok:false,message:"Select a valid company, user, section and title."};
  const target=v(form,"target_id");
  if(target&&(!uuid.test(target)||!["products","services"].includes(section)))return {ok:false,message:"Select a valid record."};
  ({error}=await db.rpc("assign_company_editor_record",{p_company:company,p_assignee:assignee,p_section:section,p_title:title,p_target:target||null}));
 }else if(operation==="save"||operation==="submit"){
  if(!uuid.test(id))return {ok:false,message:"Invalid assignment."};
  const draft=Object.fromEntries(["name","category","description","source_reference"].map(k=>[k,v(form,k)]));
  ({error}=await db.rpc("save_company_editor_task",{p_id:id,p_draft:draft,p_submit:operation==="submit"}));
 }else if(["reviewed","returned","revoked"].includes(operation)){
  if(!uuid.test(id))return {ok:false,message:"Invalid assignment."};
  ({error}=await db.rpc("review_company_editor_task",{p_id:id,p_decision:operation,p_note:v(form,"review_note")}));
 }else return {ok:false,message:"Invalid operation."};
 if(error)return {ok:false,message:"The action was not saved. Check your permissions, inputs and assignment status."};
 revalidatePath("/dashboard/company-editor");revalidatePath("/dashboard/company");revalidatePath("/admin/company-profile/[id]","page");
 return {ok:true,message:"Assignment updated. This does not publish or change approved company records."};
}

export async function companyServiceOfferAction(form:FormData):Promise<{ok:boolean;message:string}>{
 const db=await createClient();const {data:{user}}=await db.auth.getUser();
 if(!user)return {ok:false,message:"Sign in to continue."};
 const operation=v(form,"operation"),company=v(form,"company_id"),id=v(form,"service_id");
 if(!uuid.test(company)||(id&&!uuid.test(id)))return {ok:false,message:"Invalid company or service reference."};
 let error;
 if(operation==="save"||operation==="submit"){
  const name=v(form,"name"),category=v(form,"category");
  if(!name||name.length>180||!category||category.length>120)return {ok:false,message:"Enter a service name and category."};
  ({error}=await db.rpc("save_company_service_offer",{p_company:company,p_id:id||null,p_name:name,p_category:category,p_description:v(form,"description"),p_coverage:v(form,"coverage"),p_submit:operation==="submit"}));
 }else if(id&&["reviewed","returned","archived"].includes(operation)){
  ({error}=await db.rpc("review_company_service_offer",{p_company:company,p_id:id,p_decision:operation,p_note:v(form,"review_note")}));
 }else return {ok:false,message:"Invalid operation."};
 if(error)return {ok:false,message:"The service was not saved. Check permissions, fields and review status."};
 revalidatePath("/dashboard/company");revalidatePath("/admin/company-profile/[id]","page");
 return {ok:true,message:"Service record saved. Public publication is separate."};
}

export async function searchCompanyEditorUsers(company:string,query:string):Promise<{ok:boolean;users:{user_id:string;display_name:string}[]}>{
 if(!uuid.test(company)||typeof query!=="string"||query.trim().length<3||query.length>100)return {ok:false,users:[]};
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return {ok:false,users:[]};
 const {data,error}=await db.rpc("search_company_editor_users",{p_company:company,p_search:query.trim()});
 return {ok:!error,users:error?[]:(data??[]) as {user_id:string;display_name:string}[]};
}

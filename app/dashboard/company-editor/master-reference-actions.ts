"use server";
import {createClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function saveProductMasterReferences(form:FormData){
 const product=String(form.get("product_id")??"");
 const category=String(form.get("category_id")??""),brand=String(form.get("brand_id")??""),generic=String(form.get("generic_id")??"");
 if(!uuid.test(product)||[category,brand,generic].some(x=>x&&!uuid.test(x)))return {ok:false,message:"Invalid master reference."};
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return {ok:false,message:"Sign in to continue."};
 const {error}=await db.rpc("save_product_editor_master_references",{p_product:product,p_category:category||null,p_brand:brand||null,p_generic:generic||null});
 if(error)return {ok:false,message:"References not saved. Check access and approved reference choices."};
 revalidatePath("/admin/products/[id]","page");revalidatePath("/dashboard/company/products/[id]","page");
 return {ok:true,message:"Editorial references saved. Existing product labels and publication status are unchanged."};
}

import {createClient} from "@/lib/supabase/server";
import ProductMasterReferenceForm,{type MasterReferenceData} from "./ProductMasterReferenceForm";
import "./CompanyEditorAssignments.css";
export default async function ProductMasterReferences({productId}:{productId:string}){
 const db=await createClient();const {data,error}=await db.rpc("get_product_editor_master_references",{p_product:productId});
 if(error||!data)return <section className="backend-form-card"><h2>Central master references</h2><p role="alert">Reference editor unavailable. Existing records are unchanged.</p></section>;
 return <ProductMasterReferenceForm productId={productId} data={data as MasterReferenceData}/>;
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { isPakistanLocationInProvince, masterCityMatches, PAKISTAN_PROVINCES } from "@/lib/pakistan-locations";
export async function isApprovedPakistanCity(db:SupabaseClient,city:string,province:string):Promise<boolean>{
 if(!city||city.length>120||!PAKISTAN_PROVINCES.includes(province))return false;
 if(isPakistanLocationInProvince(city,province))return true;
 const {data,error}=await db.from("master_data_items").select("label,metadata").eq("category","city").eq("is_active",true);
 return !error&&(data??[]).some(row=>masterCityMatches(city,province,row));
}

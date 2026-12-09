"use server";
import {jobCompensation} from "@/lib/job-compensation";

import {proposeJobMasterTerms,emailJobReviewNotice} from "@/lib/job-review-helpers";
import {jobAdvertFile,saveJobAdvertImage} from "@/lib/job-advert-image";

import { randomUUID } from "node:crypto";
import { companyBusinessBasicsFromForm, companyContactsFromForm, companyPresentationFromForm, companyCoreFromForm, saveCompleteCompanyProfile } from "@/lib/company-profile-editor";
import { uploadPublicImage, uploadedFile } from "@/lib/admin-uploads";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  requireCompanyPermission,
  type CompanyPermission,
} from "./workspace";

const COMPANY_PATH = "/dashboard/company";

function value(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function listValue(formData: FormData, name: string) {
  return value(formData, name)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function integerValue(formData: FormData, name: string) {
  const raw = value(formData, name);
  if (!raw) return 0;

  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function message(kind: "error" | "message", text: string) {
  return `${COMPANY_PATH}?${kind}=${encodeURIComponent(text)}`;
}

function workspaceMessage(companyId:string,tab:string,view?:string) {
  return (kind:"error"|"message",text:string)=>`${COMPANY_PATH}?${new URLSearchParams({company:companyId,tab,...(view?{view}:{}),[kind]:text}).toString()}`;
}

function productMessage(
  productId: string,
  kind: "error" | "message",
  text: string,
  companyId?: string,
) {
  const selected = companyId ? `company=${encodeURIComponent(companyId)}&` : "";
  return `${COMPANY_PATH}/products/${encodeURIComponent(productId)}?${selected}${kind}=${encodeURIComponent(text)}`;
}

function slugBase(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}

function uniqueSlug(input: string) {
  const base = slugBase(input) || "item";
  return `${base}-${randomUUID().slice(0, 8)}`;
}

function requireText(formData: FormData, name: string, label: string, feedback=message) {
  const result = value(formData, name);
  if (!result) {
    redirect(feedback("error", `${label} is required.`));
  }
  return result;
}

function ensureApprovedCompany(status: string,feedback=message) {
  if (status !== "approved") {
    redirect(
      feedback(
        "error",
        "The company must be approved before submitting products or jobs.",
      ),
    );
  }
}

async function requireWorkspace(permission: CompanyPermission, formData: FormData) {
  const companyId = value(formData, "company_id");
  return requireCompanyPermission(permission, companyId || undefined);
}

export async function updateCompanyProfileAction(formData: FormData) {
  const { identity, supabase, workspace } = await requireWorkspace("company.manage", formData);
  // Return validation results without navigating away from the edited form.
  // Validate first; no database writes on invalid public or private form fields.
  try {
    companyCoreFromForm(formData,"company_name");
    companyBusinessBasicsFromForm(formData);
    companyPresentationFromForm(formData);
    companyContactsFromForm(formData);
  } catch(error) {
    return {ok:false,message:error instanceof Error ? error.message : "Invalid company profile."};
  }
  let uploadedLogo: string | null = null;
  try {
    uploadedLogo = await uploadPublicImage(supabase,uploadedFile(formData,"logo_file"),identity.userId,"company");
    await saveCompleteCompanyProfile(supabase,workspace.company_id,formData,"company_name",uploadedLogo);
  } catch(error) {
    return {ok:false,message:error instanceof Error ? error.message : "Company update failed."};
  }
  revalidatePath(COMPANY_PATH);
  revalidatePath("/companies");
  revalidatePath("/companies/"+workspace.company_id);
  return {ok:true,message:"Company profile and private management records saved."};
}

export async function createProductAction(formData: FormData) {
  const { identity, supabase, workspace } =
    await requireWorkspace("products.manage", formData);
  const message=workspaceMessage(workspace.company_id,"products","add");

  ensureApprovedCompany(workspace.company_verification_status,message);

  const productName = requireText(formData,"product_name","Product name",message);
  const category = requireText(formData,"category","Product category",message);
  const description = requireText(formData,"description","Public description",message);
  const sectors = listValue(formData, "sectors");
  const packSizes = listValue(formData, "pack_sizes");
  const species = listValue(formData, "species");
  const productionSystems = listValue(formData, "production_systems");
  const useAreas = listValue(formData, "use_areas");
  const routes = listValue(formData, "routes");

  const { data: product, error: productError } = await supabase
    .from("products")
    .insert({
      company_id: workspace.company_id,
      company_user_id: workspace.legacy_company_user_id,
      slug: uniqueSlug(productName),
      product_name: productName,
      brand_name: value(formData, "brand_name") || null,
      generic_name: value(formData, "generic_name") || null,
      category,
      sector: sectors[0] ?? null,
      product_code: value(formData, "product_code") || null,
      subclass: value(formData, "subclass") || null,
      therapeutic_class: value(formData, "therapeutic_class") || null,
      sectors,
      species,
      production_systems: productionSystems,
      use_areas: useAreas,
      routes,
      composition: value(formData, "composition") || null,
      indications: value(formData, "indications") || null,
      precautions: value(formData, "precautions") || null,
      contraindications: value(formData, "contraindications") || null,
      warnings: value(formData, "warnings") || null,
      meat_withdrawal: value(formData, "meat_withdrawal") || null,
      milk_withdrawal: value(formData, "milk_withdrawal") || null,
      egg_withdrawal: value(formData, "egg_withdrawal") || null,
      description,
      dosage_form: value(formData, "dosage_form") || null,
      strength: value(formData, "strength") || null,
      presentation: value(formData, "presentation") || null,
      packaging_type: value(formData, "packaging_type") || null,
      pack_size_value: value(formData, "pack_size_value") || null,
      pack_size_unit: value(formData, "pack_size_unit") || null,
      vaccine_type: value(formData, "vaccine_type") || null,
      concentration_value: value(formData, "concentration_value") || null,
      concentration_unit: value(formData, "concentration_unit") || null,
      administration_route: value(formData, "administration_route") || null,
      pack_sizes: packSizes,
      storage_instructions: value(formData, "storage_instructions") || null,
      temperature_range: value(formData, "temperature_range") || null,
      shelf_life: value(formData, "shelf_life") || null,
      country_of_origin: value(formData, "country_of_origin") || null,
      cold_chain: formData.get("cold_chain") === "on",
      availability: value(formData, "availability") || null,
      image_url: value(formData, "image_url") || null,
      verification_status: "pending",
      is_published: false,
      last_edited_by: identity.userId,
    })
    .select("id")
    .single();

  if (productError || !product) {
    redirect(message("error", productError?.message ?? "Product could not be created."));
  }

  const regulatoryNumber = value(formData, "regulatory_number");

  if (regulatoryNumber) {
    const { error: regulatoryError } = await supabase
      .from("product_regulatory")
      .insert({
        product_id: product.id,
        company_id: workspace.company_id,
        company_user_id: workspace.legacy_company_user_id,
        applicability: "provided",
        registration_status: "submitted",
        registration_number: regulatoryNumber,
        verification_status: "pending",
      });

    if (regulatoryError) {
      await supabase
        .from("products")
        .delete()
        .eq("id", product.id)
        .eq("company_id", workspace.company_id)
        .neq("verification_status", "approved");

      redirect(message("error", regulatoryError.message));
    }
  }

  revalidatePath(COMPANY_PATH);
  revalidatePath("/marketplace");
  redirect(COMPANY_PATH+"?company="+encodeURIComponent(workspace.company_id)+"&tab=products&message="+encodeURIComponent("Product submitted for review."));
}

export async function updateProductAction(formData: FormData) {
  const { identity, supabase, workspace } =
    await requireWorkspace("products.manage", formData);

  const productId = requireText(formData, "product_id", "Product ID");
  const productName = requireText(formData, "product_name", "Product name");
  const category = requireText(formData, "category", "Product category");
  const description = requireText(formData, "description", "Public description");
  const sectors = listValue(formData, "sectors");

  const { data: existing, error: existingError } = await supabase
    .from("products")
    .select("id,company_user_id")
    .eq("id", productId)
    .eq("company_id", workspace.company_id)
    .maybeSingle();

  if (existingError) {
    redirect(productMessage(productId, "error", existingError.message, workspace.company_id));
  }

  if (!existing) {
    redirect(productMessage(productId, "error", "Product not found or access denied.", workspace.company_id));
  }

  const regulatoryNumber = value(formData, "regulatory_number");
  const {data:currentRegulatory,error:regulatoryReadError}=await supabase.from("product_regulatory").select("registration_number").eq("product_id",productId).eq("company_id",workspace.company_id).maybeSingle();
  if(regulatoryReadError)redirect(productMessage(productId,"error","Regulatory record could not be loaded; no product changes were saved.",workspace.company_id));

  const { data:updatedProduct,error: updateError } = await supabase
    .from("products")
    .update({
      product_name: productName,
      brand_name: value(formData, "brand_name") || null,
      generic_name: value(formData, "generic_name") || null,
      category,
      sector: sectors[0] ?? null,
      product_code: value(formData, "product_code") || null,
      subclass: value(formData, "subclass") || null,
      therapeutic_class: value(formData, "therapeutic_class") || null,
      sectors,
      species: listValue(formData, "species"),
      production_systems: listValue(formData, "production_systems"),
      use_areas: listValue(formData, "use_areas"),
      routes: listValue(formData, "routes"),
      composition: value(formData, "composition") || null,
      indications: value(formData, "indications") || null,
      precautions: value(formData, "precautions") || null,
      contraindications: value(formData, "contraindications") || null,
      warnings: value(formData, "warnings") || null,
      meat_withdrawal: value(formData, "meat_withdrawal") || null,
      milk_withdrawal: value(formData, "milk_withdrawal") || null,
      egg_withdrawal: value(formData, "egg_withdrawal") || null,
      description,
      dosage_form: value(formData, "dosage_form") || null,
      strength: value(formData, "strength") || null,
      ...(formData.has("presentation") ? { presentation: value(formData, "presentation") || null } : {}),
      ...(formData.has("packaging_type") ? { packaging_type: value(formData, "packaging_type") || null } : {}),
      ...(formData.has("pack_size_value") ? { pack_size_value: value(formData, "pack_size_value") || null } : {}),
      ...(formData.has("pack_size_unit") ? { pack_size_unit: value(formData, "pack_size_unit") || null } : {}),
      ...(formData.has("vaccine_type") ? { vaccine_type: value(formData, "vaccine_type") || null } : {}),
      ...(formData.has("concentration_value") ? { concentration_value: value(formData, "concentration_value") || null } : {}),
      ...(formData.has("concentration_unit") ? { concentration_unit: value(formData, "concentration_unit") || null } : {}),
      ...(formData.has("administration_route") ? { administration_route: value(formData, "administration_route") || null } : {}),
      pack_sizes: listValue(formData, "pack_sizes"),
      storage_instructions: value(formData, "storage_instructions") || null,
      temperature_range: value(formData, "temperature_range") || null,
      shelf_life: value(formData, "shelf_life") || null,
      country_of_origin: value(formData, "country_of_origin") || null,
      cold_chain: formData.get("cold_chain") === "on",
      availability: value(formData, "availability") || null,
      image_url: value(formData, "image_url") || null,
      last_edited_by: identity.userId,
    })
    .eq("id", productId)
    .eq("company_id", workspace.company_id).select("id").maybeSingle();

  if (updateError || !updatedProduct) {
    redirect(productMessage(productId, "error", updateError?.message ?? "Product update was not confirmed.", workspace.company_id));
  }

  if (regulatoryNumber && regulatoryNumber !== (currentRegulatory?.registration_number ?? "")) {
    // Existing review fields are protected by the database trigger. Only changed evidence is resubmitted.
    const response=currentRegulatory
      ? await supabase.from("product_regulatory").update({applicability:"provided",registration_status:"submitted",registration_number:regulatoryNumber}).eq("product_id",productId).eq("company_id",workspace.company_id).select("product_id").maybeSingle()
      : await supabase.from("product_regulatory").insert({product_id:productId,company_id:workspace.company_id,company_user_id:existing.company_user_id,applicability:"provided",registration_status:"submitted",registration_number:regulatoryNumber,verification_status:"pending"}).select("product_id").maybeSingle();
    if(response.error||!response.data)redirect(productMessage(productId,"error","Product details were saved, but the regulatory reference was not confirmed. Review the saved product and retry the reference.",workspace.company_id));
  }

  revalidatePath(COMPANY_PATH);
  revalidatePath(`${COMPANY_PATH}/products/${productId}`);
  revalidatePath("/marketplace");
  redirect(productMessage(productId, "message", "Product saved successfully.", workspace.company_id));
}

export async function deletePendingProductAction(formData: FormData) {
  const { supabase, workspace } = await requireWorkspace("products.manage", formData);
  const message=workspaceMessage(workspace.company_id,"products");
  const productId = requireText(formData,"product_id","Product ID",message);

  const { data, error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("company_id", workspace.company_id)
    .neq("verification_status", "approved")
    .select("id")
    .maybeSingle();

  if (error) {
    redirect(message("error", error.message));
  }

  if (!data) {
    redirect(
      message(
        "error",
        "Only a non-approved product belonging to this company can be removed.",
      ),
    );
  }

  revalidatePath(COMPANY_PATH);
  redirect(COMPANY_PATH+"?company="+encodeURIComponent(workspace.company_id)+"&tab=products&message="+encodeURIComponent("Product removed."));
}

export async function updateInquiryStatusAction(formData: FormData) {
  const { supabase, workspace } = await requireWorkspace("products.manage", formData);
  const message=workspaceMessage(workspace.company_id,"inquiries");
  const inquiryId = requireText(formData,"inquiry_id","Inquiry ID",message);
  const status = value(formData, "status");
  const allowed = new Set(["reviewing", "responded", "closed"]);

  if (!allowed.has(status)) {
    redirect(message("error", "Choose a valid inquiry status."));
  }

  const { data, error } = await supabase
    .from("product_inquiries")
    .update({ status })
    .eq("id", inquiryId)
    .eq("company_id", workspace.company_id)
    .select("id")
    .maybeSingle();

  if (error) {
    redirect(message("error", error.message));
  }

  if (!data) {
    redirect(message("error", "Inquiry not found or access denied."));
  }

  revalidatePath(COMPANY_PATH);
  redirect(COMPANY_PATH+"?company="+encodeURIComponent(workspace.company_id)+"&tab=inquiries&message="+encodeURIComponent("Inquiry status updated."));
}

export async function createJobAction(formData: FormData) {
  const {supabase,workspace,identity} = await requireWorkspace("jobs.manage", formData);
  const message=workspaceMessage(workspace.company_id,"jobs","add");
  ensureApprovedCompany(workspace.company_verification_status,message);

  let advert:File|null=null;
  try{advert=jobAdvertFile(formData);}
  catch(e){redirect(message("error",e instanceof Error?e.message:"Invalid advertisement image."));}
  const title = requireText(formData,"title","Job title",message);
  const description = requireText(formData,"job_description","Job description",message);
  const requestedScope = value(formData,"coverage_scope");
  const scopes = ["nationwide","province","region","territory","area","district","city","multiple","flexible"];
  if (!scopes.includes(requestedScope)) redirect(message("error","Select a valid job location scope."));
  const needsProvince = !["nationwide","flexible"].includes(requestedScope);
  const province = needsProvince ? value(formData,"province") : "";
  if (needsProvince && !province) redirect(message("error","Province or territory is required."));
  const districts = needsProvince ? [...new Set(listValue(formData,"coverage_districts"))] : [];
  const cities = needsProvince ? [...new Set(listValue(formData,"coverage_cities"))] : [];
  const tehsil = needsProvince ? value(formData,"tehsil") : "";
  if(requestedScope==="district"&&!districts.length) redirect(message("error","Select at least one district."));
  if(requestedScope==="city"&&!cities.length) redirect(message("error","Select at least one city."));
  const isSalesScope = ["region","territory","area"].includes(requestedScope);
  const regionName = isSalesScope ? value(formData,"region_name") : "";
  if(isSalesScope && !regionName) redirect(message("error","Enter the company region or territory name."));
  const scope = requestedScope === "province" && (districts.length>0 || cities.length>0) ? "multiple" : requestedScope;
  const label = requestedScope === "nationwide" ? "Across Pakistan" :
    requestedScope === "flexible" ? "Location not specified" :
    value(formData,"coverage_display") || [regionName,province,...districts,...cities].filter(Boolean).join(", ");
  const rawExperience=value(formData,"minimum_experience");
  if(rawExperience && (!/^\d+$/.test(rawExperience) || !Number.isSafeInteger(Number(rawExperience)))) {
    redirect(message("error","Experience must be a nonnegative whole number."));
  }
  const companyId=workspace.company_id;
  let regionId:string|null=null;
  if(isSalesScope) {
    const {data: existing,error:findError}=await supabase.from("company_regions")
      .select("id,region_type,province").eq("company_id",companyId).eq("name",regionName).maybeSingle();
    if(findError) redirect(message("error",findError.message));
    if(existing) {
      if(existing.region_type!==requestedScope || existing.province!==province)
        redirect(message("error","A different region with that name already exists for this employer."));
      regionId=existing.id;
    } else {
      const {data: created,error:regionError}=await supabase.from("company_regions")
        .insert({company_id:companyId,name:regionName,region_type:requestedScope,
          province,created_by:identity.userId}).select("id").single();
      if(regionError || !created) redirect(message("error",regionError?.message || "Could not save sales region."));
      regionId=created.id;
    }
  }
  let compensation;
  try{compensation=jobCompensation(formData);}catch(e){redirect(message("error",e instanceof Error?e.message:"Check job salary."));}
  const {data: job,error}=await supabase.from("jobs").insert({
    ...compensation,
    company_id:companyId,company_user_id:workspace.legacy_company_user_id,
    slug:uniqueSlug(title),title,description,
    sector:value(formData,"job_sector") || null,
    province:province || null,
    district:districts.length===1?districts[0]:null,
    city:cities.length===1?cities[0]:null,
    tehsil:tehsil || null,
    employment_type:value(formData,"employment_type") || "Not specified",
    minimum_qualification:value(formData,"minimum_qualification") || null,
    minimum_experience:rawExperience ? Number(rawExperience) : null,
    deadline:value(formData,"deadline") || null,
    verification_status:"pending",is_published:false,
  }).select("id").single();
  if(error || !job) redirect(message("error",error?.message || "Could not submit job."));
  const jobId:string=job.id;
  const removeIncomplete = async (reason:string):Promise<never> => {
    const {error:rollbackError}=await supabase.from("jobs").delete().eq("id",jobId).eq("company_id",companyId);
    redirect(message("error",rollbackError ? reason+" Draft cleanup also failed." : reason+" Incomplete draft removed."));
  };
  const {error:coverageError}=await supabase.from("job_coverage").insert({
    job_id:jobId,scope,province:province || null,region_id:regionId,display_text:label
  });
  if(coverageError) await removeIncomplete("Could not save location coverage: "+coverageError.message);

  const areas=[
    ...districts.map(name=>({job_id:jobId,area_level:"district",province,district:name,city:null,label:name})),
    ...cities.map(name=>({job_id:jobId,area_level:"city",province,district:null,city:name,label:name})),
  ];
  if(areas.length) {
    const {error:areaError}=await supabase.from("job_coverage_areas").insert(areas);
    if(areaError) await removeIncomplete("Could not save locations: "+areaError.message);
    if(regionId) {
      const {data:current,error:readError}=await supabase.from("company_region_areas")
        .select("area_level,label").eq("region_id",regionId);
      if(readError) await removeIncomplete("Could not read sales region areas.");
      const known=new Set((current ?? []).map(x=>x.area_level+":"+x.label.toLowerCase()));
      const missing=areas.filter(x=>!known.has(x.area_level+":"+x.label.toLowerCase()));
      if(missing.length) {
        const {error:regionAreaError}=await supabase.from("company_region_areas").insert(
          missing.map(x=>({region_id:regionId,area_level:x.area_level,province,
            district:x.district,city:x.city,label:x.label}))
        );
        if(regionAreaError) await removeIncomplete("Could not save region mapping: "+regionAreaError.message);
      }
    }
  }
  try{await saveJobAdvertImage(supabase,jobId,identity.userId,advert);}
  catch(e){redirect(message("error","Job draft saved without advertisement: "+(e instanceof Error?e.message:"Upload error")));}
  await proposeJobMasterTerms({
    jobId,userId:identity.userId,sector:value(formData,"job_sector"),
    qualification:value(formData,"minimum_qualification"),cities,districts,tehsil,province
  });
  await emailJobReviewNotice(jobId,title,workspace.canonical_name);
  revalidatePath(COMPANY_PATH);
  revalidatePath("/admin");
  revalidatePath("/admin/reviews");
  revalidatePath("/admin/data");
  revalidatePath("/jobs");
  redirect(COMPANY_PATH+"?company="+encodeURIComponent(workspace.company_id)+"&tab=jobs&submitted="+encodeURIComponent(jobId));
}

export async function deletePendingJobAction(formData: FormData) {
  const { supabase, workspace } = await requireWorkspace("jobs.manage", formData);
  const message=workspaceMessage(workspace.company_id,"jobs");
  const jobId = requireText(formData,"job_id","Job ID",message);

  const { data, error } = await supabase
    .from("jobs")
    .delete()
    .eq("id", jobId)
    .eq("company_id", workspace.company_id)
    .neq("verification_status", "approved")
    .select("id")
    .maybeSingle();

  if (error) {
    redirect(message("error", error.message));
  }

  if (!data) {
    redirect(
      message(
        "error",
        "Only a non-approved job belonging to this company can be removed.",
      ),
    );
  }

  revalidatePath(COMPANY_PATH);
  redirect(COMPANY_PATH+"?company="+encodeURIComponent(workspace.company_id)+"&tab=jobs&message="+encodeURIComponent("Job removed."));
}

export async function saveCompanyInventoryAction(formData:FormData) {
  const {supabase,workspace}=await requireWorkspace("products.manage",formData);
  const productId=value(formData,"product_id"), quantity=value(formData,"quantity"), unit=value(formData,"stock_unit"), revision=value(formData,"revision");
  const fail=(msg:string)=>productMessage(productId,"error",msg,workspace.company_id);
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(productId)) redirect(workspaceMessage(workspace.company_id,"products")("error","Invalid product."));
  if(!/^\d{1,10}$/.test(quantity)||Number(quantity)>1000000000||!/^\d{1,10}$/.test(revision)||Number(revision)>2147483646||!["unit","pack","box","bottle","bag","carton"].includes(unit))redirect(fail("Enter a valid whole stock quantity and unit."));
  const {data,error}=await supabase.rpc("save_company_product_inventory",{p_company:workspace.company_id,p_product:productId,p_quantity:Number(quantity),p_unit:unit,p_expected_revision:Number(revision)});
  if(error||typeof data!=="number")redirect(fail(error?.code==="40001"?"Inventory changed. Reload and try again.":"Inventory could not be saved. Check access and database readiness."));
  revalidatePath(COMPANY_PATH);revalidatePath(`${COMPANY_PATH}/products/${productId}`);
  redirect(productMessage(productId,"message","Private inventory count saved.",workspace.company_id));
}

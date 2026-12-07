"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function productPath(slug: string, kind: "error" | "message", text: string) {
  return `/marketplace/${encodeURIComponent(slug)}?${kind}=${encodeURIComponent(text)}`;
}

export async function createProductInquiryAction(formData: FormData) {
  const slug = field(formData, "slug");
  const productId = field(formData, "product_id");
  const identity = await getCurrentIdentity();
  if (!identity) {
    redirect(`/login?next=${encodeURIComponent(`/marketplace/${slug}`)}`);
  }
  if (identity.profile?.account_status !== "active") redirect("/dashboard?section=account");
  const inquiryType = field(formData, "inquiry_type");
  const contactName = field(formData, "contact_name");
  const contactEmail = field(formData, "contact_email");
  const message = field(formData, "message");
  const quantity = field(formData, "requested_quantity");
  const city = field(formData, "delivery_city");
  const address = field(formData, "delivery_address");
  const phone = field(formData, "contact_phone");
  if (
    !productId ||
    !contactName ||
    !contactEmail ||
    !message || message.length > 2000 || contactName.length > 160 ||
    contactEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) ||
    phone.length > 40 || city.length > 120 || address.length > 300 ||
    (quantity && (!/^\d{1,6}$/.test(quantity) || Number(quantity) < 1 || Number(quantity) > 100000)) ||
    !["information", "quotation", "contact"].includes(inquiryType)
  ) {
    redirect(productPath(slug, "error", "Complete all required request fields."));
  }

  const supabase = await createClient();
  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id, company_user_id, company_id, slug")
    .eq("id", productId)
    .eq("verification_status", "approved")
    .eq("is_published", true)
    .maybeSingle();
  if (productError || !product) {
    redirect(productPath(slug, "error", "This product is not available."));
  }

  const { error } = await supabase.from("product_inquiries").insert({
    product_id: product.id,
    company_user_id: product.company_user_id,
    company_id: product.company_id,
    requester_id: identity.userId,
    inquiry_type: inquiryType,
    contact_name: contactName,
    contact_email: contactEmail,
    contact_phone: phone || null,
    requested_quantity: quantity ? Number(quantity) : null,
    delivery_city: city || null,
    delivery_address: address || null,
    organization: field(formData, "organization") || null,
    message,
  });
  if (error) redirect(productPath(slug, "error", "Your product request could not be saved. Please try again."));
  revalidatePath("/dashboard/company");
  redirect(productPath(slug, "message", "Your request was sent to the company."));
}

export async function toggleSavedProductAction(formData: FormData) {
  const slug = field(formData, "slug");
  const productId = field(formData, "product_id");
  const identity = await getCurrentIdentity();
  if (!identity) {
    redirect(`/login?next=${encodeURIComponent(`/marketplace/${slug}`)}`);
  }
  if (!productId) redirect(productPath(slug, "error", "Product ID is missing."));

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("saved_products")
    .select("product_id")
    .eq("user_id", identity.userId)
    .eq("product_id", productId)
    .maybeSingle();
  if (existing) {
    const { error } = await supabase
      .from("saved_products")
      .delete()
      .eq("user_id", identity.userId)
      .eq("product_id", productId);
    if (error) redirect(productPath(slug, "error", error.message));
    revalidatePath(`/marketplace/${slug}`);
    redirect(productPath(slug, "message", "Product removed from saved items."));
  }

  const { error } = await supabase.from("saved_products").insert({
    user_id: identity.userId,
    product_id: productId,
  });
  if (error) redirect(productPath(slug, "error", error.message));
  revalidatePath(`/marketplace/${slug}`);
  redirect(productPath(slug, "message", "Product saved to your account."));
}

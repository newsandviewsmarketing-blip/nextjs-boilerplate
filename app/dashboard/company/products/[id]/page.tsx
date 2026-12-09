import ProductMasterReferences from "@/app/components/ProductMasterReferences";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "../../../../components/SiteHeader";
import SiteFooter from "../../../../components/SiteFooter";
import FormMessage from "../../../../components/FormMessage";
import FormSubmitButton from "../../../../components/FormSubmitButton";
import ProductEditorFields from "../../../../components/ProductEditorFields";
import { updateProductAction } from "../../actions";
import {
  getCurrentCompanyWorkspace,
  workspaceHasPermission,
} from "../../workspace";

export const dynamic = "force-dynamic";

type ProductEditRow = {
  id: string;
  product_name: string;
  brand_name: string | null;
  generic_name: string | null;
  category: string;
  product_code: string | null;
  subclass: string | null;
  therapeutic_class: string | null;
  sectors: string[] | null;
  species: string[] | null;
  production_systems: string[] | null;
  use_areas: string[] | null;
  routes: string[] | null;
  composition: string | null;
  indications: string | null;
  precautions: string | null;
  contraindications: string | null;
  warnings: string | null;
  meat_withdrawal: string | null;
  milk_withdrawal: string | null;
  egg_withdrawal: string | null;
  description: string | null;
  dosage_form: string | null;
  strength: string | null;
  pack_sizes: string[] | null;
  storage_instructions: string | null;
  temperature_range: string | null;
  shelf_life: string | null;
  country_of_origin: string | null;
  cold_chain: boolean;
  availability: string | null;
  image_url: string | null;
  verification_status: string;
  rejection_reason: string | null;
};

export default async function CompanyProductEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; message?: string; company?: string }>;
}) {
  const [{ id }, formParams] = await Promise.all([params, searchParams]);
  const { supabase, workspace } = await getCurrentCompanyWorkspace(formParams.company);

  if (!workspaceHasPermission(workspace, "products.manage")) {
    redirect(
      `/dashboard/company?error=${encodeURIComponent(
        "You do not have permission to edit company products.",
      )}`,
    );
  }

  const [{ data: product, error: productError }, { data: regulatory, error: regulatoryError }] =
    await Promise.all([
      supabase
        .from("products")
        .select(
          "id, product_name, brand_name, generic_name, category, product_code, subclass, therapeutic_class, sectors, species, production_systems, use_areas, routes, composition, indications, precautions, contraindications, warnings, meat_withdrawal, milk_withdrawal, egg_withdrawal, description, dosage_form, strength, pack_sizes, storage_instructions, temperature_range, shelf_life, country_of_origin, cold_chain, availability, image_url, verification_status, rejection_reason",
        )
        .eq("id", id)
        .eq("company_id", workspace.company_id)
        .maybeSingle(),
      supabase
        .from("product_regulatory")
        .select("registration_number")
        .eq("product_id", id)
        .eq("company_id", workspace.company_id)
        .maybeSingle(),
    ]);

  if (productError) {
    redirect(`/dashboard/company?error=${encodeURIComponent(productError.message)}`);
  }
  if (regulatoryError) {
    redirect(`/dashboard/company?error=${encodeURIComponent(regulatoryError.message)}`);
  }
  if (!product) notFound();

  const row = product as ProductEditRow;

  return (
    <main>
      <SiteHeader />
      <section className="dashboard-hero">
        <div className="shell dashboard-hero-row">
          <div>
            <span className="section-kicker">PRODUCT EDITOR</span>
            <h1>{row.product_name}</h1>
            <p>Company: {workspace.canonical_name}</p>
          </div>
          <Link className="button button-secondary" href={`/dashboard/company?company=${encodeURIComponent(workspace.company_id)}`}>
            Back to company
          </Link>
        </div>
      </section>

      <section className="section compact-section">
        <div className="shell">
          <FormMessage {...formParams} />

          {row.rejection_reason && (
            <div className="setup-notice">
              <h2>Review note</h2>
              <p>{row.rejection_reason}</p>
            </div>
          )}

          <form className="backend-form-card" action={updateProductAction}>
            <input type="hidden" name="product_id" value={row.id} />
            <input type="hidden" name="company_id" value={workspace.company_id} />
            <div className="section-heading">
              <span className="section-kicker">{row.verification_status.toUpperCase()}</span>
              <h2>Edit product information.</h2>
              <p>Material changes may return an approved record to review.</p>
            </div>
            <ProductEditorFields product={{...row,regulatory_number:regulatory?.registration_number??null}}/>
            <FormSubmitButton pendingLabel="Saving and submitting changes...">
              Save and submit changes
            </FormSubmitButton>
          </form>
          <ProductMasterReferences productId={row.id}/>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}

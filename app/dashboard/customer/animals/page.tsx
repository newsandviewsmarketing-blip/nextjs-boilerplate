import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "../../../components/SiteHeader";
import SiteFooter from "../../../components/SiteFooter";
import { createClient } from "@/lib/supabase/server";
import { getCurrentIdentity } from "@/lib/auth";
import { speciesOptions } from "@/lib/clinical-fields";
import { addCustomerAnimal } from "../actions";

export default async function CustomerAnimalsPage({ searchParams }: {
  searchParams: Promise<{ result?: string; page?: string }>;
}) {
  const db = await createClient();
  const [{ data: { user } }, identity, params] = await Promise.all([db.auth.getUser(), getCurrentIdentity(), searchParams]);
  if (!user?.email_confirmed_at) redirect("/login?next=/dashboard/customer/animals");
  if (identity?.profile?.account_status !== "active") redirect("/dashboard?section=account");

  const page = /^\d{1,4}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const start = (page - 1) * 25;
  const { data: animals, error } = await db.from("clinical_animals").select("id,name,species,breed")
    .eq("owner_id", user.id).order("created_at", { ascending: false }).order("id").range(start, start + 25);

  return <main>
    <SiteHeader />
    <section className="section"><div className="shell">
      <Link href="/dashboard/customer">Back to customer dashboard</Link>
      <h1>My animals</h1>
      {params.result === "saved" && <p role="status">Animal saved.</p>}
      {params.result === "invalid" && <p role="alert">Check the animal name, species and breed.</p>}
      {(params.result === "error" || error) && <p role="alert">Animal records are temporarily unavailable. Please try again.</p>}
      {!error && <>
        <form className="backend-form-card backend-form" action={addCustomerAnimal}>
          <h2>Add an animal, flock or herd</h2>
          <div className="form-grid">
            <label>Name or identifier<input name="name" maxLength={160} required /></label>
            <label>Species<select name="species" defaultValue="" required>
              <option value="" disabled>Select species</option>
              {speciesOptions.map(species => <option key={species}>{species}</option>)}
            </select></label>
            <label>Breed or strain (optional)<input name="breed" maxLength={160} /></label>
          </div>
          <button type="submit" className="button button-primary">Save animal</button>
        </form>
        {animals?.length === 0 && <p>No saved animals yet.</p>}
        <ul className="workspace-record-list">
          {animals?.slice(0, 25).map(animal => <li key={animal.id}>
            <strong>{animal.name}</strong><p>{[animal.species, animal.breed].filter(Boolean).join(" · ")}</p>
          </li>)}
        </ul>
        <nav className="card-actions" aria-label="Animal pages">
          {page > 1 && <Link href={`?page=${page - 1}`}>Previous page</Link>}
          {(animals?.length ?? 0) > 25 && page < 9999 && <Link href={`?page=${page + 1}`}>Next page</Link>}
        </nav>
      </>}
    </div></section>
    <SiteFooter />
  </main>;
}

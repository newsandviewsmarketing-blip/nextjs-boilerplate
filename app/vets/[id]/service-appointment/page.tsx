import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { vetServiceSpeciesLabels, type VetServiceSector } from "@/lib/vet-practice-services";
import { requestReviewedService } from "./actions";
import { isSyntheticCheckoutPreview } from "@/lib/synthetic-checkout-preview";

export const dynamic = "force-dynamic";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Offer = { id: string; service_name: string; species: string; sector?: VetServiceSector; fee_pkr: number; revision: string };
type Slot = { slot_time: string; duration_minutes: number };
const money = new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR" });

export default async function ReviewedServiceAppointmentPage({params,searchParams}: {
  params: Promise<{id:string}>;
  searchParams: Promise<{offer?:string;animal?:string;date?:string;result?:string}>;
}) {
  const [{id}, q] = await Promise.all([params,searchParams]);
  const synthetic=isSyntheticCheckoutPreview();
  if (!uuid.test(id) || !q.offer || !uuid.test(q.offer)) notFound();
  const db=await createClient();
  const {data,error}=await db.from("public_reviewed_vet_service_offers")
    .select("id,service_name,sector,species,fee_pkr,revision").eq("id",q.offer).eq("veterinarian_user_id",id).order("species");
  const offers=(data??[]) as Offer[];
  if (!offers.length && !error) notFound();
  const eligible=offers.find((row)=>row.species===q.animal);
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Karachi"});
  const selectedDate=q.date&&/^\d{4}-\d{2}-\d{2}$/.test(q.date)?q.date:undefined;
  const slotResult=eligible&&selectedDate
    ? await db.rpc("get_veterinarian_open_slots",{p_veterinarian_user_id:id,p_date:selectedDate})
    : null;
  const slots=(slotResult?.data??[]) as Slot[];
  const identity = slots.length ? await getCurrentIdentity() : null;
  const bookingQuery = new URLSearchParams({ offer: q.offer });
  if (eligible) bookingQuery.set("animal", eligible.species);
  if (selectedDate) bookingQuery.set("date", selectedDate);
  const loginHref = `/login?next=${encodeURIComponent(`/vets/${id}/service-appointment?${bookingQuery}`)}`;
  const label = (row: Offer) => row.sector ? (vetServiceSpeciesLabels({sector:row.sector,species:[row.species]})[0]??row.species) : row.species;
  return <main className="section"><div className="shell">
    <Link href={`/vets/${id}`}>Back to veterinarian profile</Link>
    <h1>{offers[0]?.service_name ?? "Request an online veterinary service"}</h1>
    {synthetic && <p role="status">Preview only: use synthetic accounts and animal details. No money will be collected.</p>}
    {q.result==="sent" && <p role="status">Request sent. Check My appointments for confirmation.</p>}
    {q.result==="error" && <p role="alert">This request could not be saved. Review the service, current price and available time before trying again.</p>}
    {error ? <p role="alert">Service appointment access is temporarily unavailable.</p> : <>
      <p>Online appointment. Published fee: {money.format(Number(offers[0].fee_pkr))}. Times use Pakistan Standard Time. A request is not a confirmed visit or payment.</p>
      <form className="backend-form-card" method="get">
        <input type="hidden" name="offer" value={q.offer} />
        <label>Animal <select name="animal" required defaultValue={eligible?.species??""}>
          <option value="" disabled>Select an approved animal</option>
          {offers.map((row)=><option key={row.species} value={row.species}>{label(row)}</option>)}
        </select></label>
        <label>Date <input type="date" name="date" min={today} required defaultValue={selectedDate} /></label>
        <button className="button button-secondary" type="submit">Show available times</button>
      </form>
      {slotResult?.error && <p role="alert">Available times could not be loaded for this date.</p>}
      {slotResult && !slotResult.error && slots.length===0 && <p role="status">No times available. Choose another date.</p>}
      {eligible && selectedDate && slots.length > 0 && !identity && <Link className="button button-primary" href={loginHref}>Sign in to request an appointment</Link>}
      {eligible && selectedDate && slots.length>0 && identity && <form className="backend-form-card backend-form" action={requestReviewedService}>
        <input type="hidden" name="veterinarian" value={id} />
        <input type="hidden" name="offer" value={eligible.id} />
        <input type="hidden" name="revision" value={eligible.revision} />
        <input type="hidden" name="animal" value={eligible.species} />
        <input type="hidden" name="date" value={selectedDate} />
        <input type="hidden" name="key" value={randomUUID()} />
        <label>Time (PKT) <select name="time" required defaultValue="">
          <option value="" disabled>Select a time</option>
          {slots.map((s)=><option key={s.slot_time} value={s.slot_time.slice(0,5)}>{s.slot_time.slice(0,5)} ({s.duration_minutes} min)</option>)}
        </select></label>
        {synthetic && <label>Animal profile name <input name="animal_name" required maxLength={80} /></label>}
        <label>Name <input name="name" autoComplete="name" defaultValue={identity.profile?.full_name ?? ""} required maxLength={160} /></label>
        <label>Email <input name="email" autoComplete="email" defaultValue={identity.email} type="email" maxLength={254} /></label>
        <label>Phone <input name="phone" autoComplete="tel" defaultValue={identity.profile?.phone ?? ""} type="tel" maxLength={40} /></label>
        <p>Enter email or phone. Do not include private documents in the reason.</p>
        <label>Reason <textarea name="reason" rows={3} required minLength={3} maxLength={2000} /></label>
        <button className="button button-primary" type="submit">{synthetic?"Hold test appointment":"Request appointment"}</button>
      </form>}
    </>}
  </div></main>;
}

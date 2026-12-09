import Link from "next/link";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { getCurrentIdentity } from "@/lib/auth";
import { requestVeterinarianAppointment } from "./actions";
import "./appointment-request.css";

export default async function AppointmentRequestForm({ veterinarianId, feePkr, selectedDate, slots, slotLoadFailed, minDate, maxDate }: { veterinarianId: string; feePkr: number | null; selectedDate?: string; slots?: {time:string;duration:number}[]; slotLoadFailed?: boolean;minDate:string;maxDate:string }) {
  const showRequest = Boolean(selectedDate && !slotLoadFailed && slots?.length);
  const identity = showRequest ? await getCurrentIdentity() : null;
  const { data: animals, error: animalsError } = identity ? await (await createClient()).from("clinical_animals")
    .select("id,name,species").eq("owner_id", identity.userId).order("name").limit(100) : { data: null, error: null };
  return <section id="appointment" className="backend-form-card vet-appointment-request" aria-label="Request a veterinarian appointment">
    <h2>Request an appointment</h2>
    <p>Choose a time in Pakistan Standard Time. The veterinarian must confirm your request before it becomes a booking.</p>
    {feePkr != null && <p>Published consultation fee: PKR {Number(feePkr).toLocaleString("en-PK")}</p>}
    <form method="get" action={`/vets/${encodeURIComponent(veterinarianId)}#appointment`} className="va-slot-search">
      <label>Choose a date<input name="date" type="date" required min={minDate} max={maxDate} defaultValue={selectedDate}/></label>
      <button className="button button-secondary" type="submit">Show available times</button>
    </form>
    {selectedDate&&slotLoadFailed&&<p role="alert">Open times could not be loaded. Please try again.</p>}
    {selectedDate&&!slotLoadFailed&&slots?.length===0&&<p role="status">No appointment times are available on this date. Choose another date.</p>}
    {showRequest && identity && <form action={requestVeterinarianAppointment} className="backend-form">
      <input type="hidden" name="veterinarian_user_id" value={veterinarianId}/><input type="hidden" name="idempotency_key" value={randomUUID()}/><input type="hidden" name="starts_on" value={selectedDate}/>
      <label>Available time (PKT)<select name="starts_at" required defaultValue=""><option value="" disabled>Select a time</option>{slots?.map(slot=><option key={slot.time} value={slot.time}>{slot.time}</option>)}</select></label>
      <p className="form-help">Each appointment is {slots?.[0]?.duration ?? 30} minutes.</p>
      <label>Appointment type<select name="booking_mode" defaultValue="online"><option value="online">Online consultation</option><option value="home_visit">Home visit</option><option value="farm_visit">Farm visit</option></select></label>
      <label>Your name<input name="contact_name" required maxLength={160} autoComplete="name" defaultValue={identity.profile?.full_name ?? ""}/></label>
      <label>Email<input name="contact_email" type="email" maxLength={254} autoComplete="email" defaultValue={identity.email}/></label>
      <label>Phone<input name="contact_phone" type="tel" maxLength={40} autoComplete="tel" defaultValue={identity.profile?.phone ?? ""}/></label>
      <p className="form-help">Provide an email address or phone number.</p>
      {animalsError && <p role="alert">Saved animal records are temporarily unavailable. You can still enter the species manually.</p>}
      {Boolean(animals?.length) && <label>Saved animal<select name="animal_id" defaultValue="">
        <option value="">Enter a species manually</option>
        {animals?.map(animal => <option key={animal.id} value={animal.id}>{animal.name} ({animal.species})</option>)}
      </select></label>}
      <label>Species if entering manually<input name="animal_species" maxLength={80} placeholder="For example, dog, cat, dairy cow"/></label>
      <Link href="/dashboard/customer/animals">Manage saved animals</Link>
      <label>Reason for appointment<textarea name="reason" required minLength={3} maxLength={2000} rows={4}/></label>
      <button className="button button-primary" type="submit">Send appointment request</button>
    </form>}
    {showRequest && !identity && <p className="form-help">You must be signed in to request an appointment. <Link href={`/login?next=${encodeURIComponent(`/vets/${veterinarianId}${selectedDate?`?date=${selectedDate}`:""}#appointment`)}`}>Sign in</Link>.</p>}
  </section>;
}

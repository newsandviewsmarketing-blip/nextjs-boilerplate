import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { manageVeterinarianAppointment } from "./actions";
import { isAppointmentDate } from "@/lib/appointment-input";
import "./appointments.css";

export const dynamic = "force-dynamic";
type Appointment = {
  id: string; requester_id: string | null; veterinarian_user_id: string; clinic_request_id:string|null;clinic_id:string|null;
  starts_at: string; ends_at: string; status: string; booking_mode: string;
  fee_pkr: number | string; duration_minutes: number; contact_name: string | null;
  contact_email: string | null; contact_phone: string | null;
  animal_species: string | null; reason: string | null;
};

function pktDate(date:Date){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}).format(date)}
function plusDays(value:string,days:number){const date=new Date(`${value}T00:00:00Z`);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10)}
function mondayOf(value:string){const date=new Date(`${value}T00:00:00Z`);date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));return date.toISOString().slice(0,10)}
function localMidnight(value:string){return new Date(`${value}T00:00:00+05:00`).toISOString()}

export default async function VeterinarianAppointmentsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string;week?:string;view?:string }> }) {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard/appointments");
  if (identity.profile?.account_status !== "active") redirect("/dashboard");
  const db = await createClient();
  const params = await searchParams;
  const customerView = params.view === "customer";
  const calendarHref = (week: string) => `/dashboard/appointments?week=${week}${customerView ? "&view=customer" : ""}`;
  const selectedWeek=mondayOf(isAppointmentDate(params.week)?params.week:pktDate(new Date()));
  const weekAfter=plusDays(selectedWeek,7);
  const fields="id,requester_id,veterinarian_user_id,clinic_request_id,clinic_id,starts_at,ends_at,status,booking_mode,fee_pkr,duration_minutes,contact_name,contact_email,contact_phone,animal_species,reason";
  const appointmentQuery = () => {
    const query = db.from("vet_appointments").select(fields);
    return customerView ? query.eq("requester_id", identity.userId) : query;
  };
  const [{data,error},{data:weekData,error:weekError}]=await Promise.all([
    appointmentQuery().order("starts_at",{ascending:false}).limit(100),
    appointmentQuery().gte("starts_at",localMidnight(selectedWeek)).lt("starts_at",localMidnight(weekAfter)).order("starts_at").limit(300),
  ]);
  const appointments = (data ?? []) as Appointment[];
  const appointmentIds=appointments.map((row)=>row.id);
  const snapshotResult=appointmentIds.length
    ? await db.from("vet_appointments").select("id,service_offer_snapshot").in("id",appointmentIds)
    : {data:[]};
  const serviceNames=new Map<string,string>();
  for (const row of snapshotResult.data??[]) {
    if (typeof row.service_offer_snapshot?.name==="string") serviceNames.set(row.id,row.service_offer_snapshot.name);
  }
  const calendarAppointments=(weekData??[]) as Appointment[];
  const incoming = customerView ? [] : appointments.filter(a => a.veterinarian_user_id === identity.userId && a.status === "requested");
  const outgoing = appointments.filter(a => a.requester_id === identity.userId && a.status === "requested");
  const active = appointments.filter(a => a.status === "scheduled");
  const history = appointments.filter(a => !["scheduled", "requested"].includes(a.status));
  const days=Array.from({length:7},(_,offset)=>plusDays(selectedWeek,offset));
  const renderCard = (a: Appointment) => {
    const isProvider = !customerView && a.veterinarian_user_id === identity.userId;
    const isCustomer=a.requester_id===identity.userId;
    const isDirect=a.clinic_request_id===null;
    return <article className="backend-form-card" key={a.id}>
      <div className="profile-chips"><span>{a.clinic_id?isCustomer?"Your clinic booking":"Clinic booking":isProvider ? "Appointment request" : "Your appointment"}</span><span>{a.status}</span><span>{a.booking_mode.replaceAll("_", " ")}</span></div>
      <h3>{new Date(a.starts_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })} PKT</h3>
      <p>{a.duration_minutes} minutes · PKR {Number(a.fee_pkr).toLocaleString("en-PK")}</p>
      {serviceNames.has(a.id) && <p><strong>Service:</strong> {serviceNames.get(a.id)}</p>}
      {a.animal_species && <p><strong>Animal:</strong> {a.animal_species}</p>}
      {a.reason && <p><strong>Reason:</strong> {a.reason}</p>}
      {!isCustomer && (isProvider||a.clinic_id!==null) && <div><p><strong>Contact:</strong> {a.contact_name || "Customer"}</p>{a.contact_email && <p><a href={`mailto:${a.contact_email}`}>{a.contact_email}</a></p>}{a.contact_phone && <p><a href={`tel:${a.contact_phone}`}>{a.contact_phone}</a></p>}</div>}
      {(a.status === "requested" || a.status === "scheduled") && <div className="card-actions">
        {isDirect&&a.status === "requested" && isProvider && <>
          <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/><button className="button button-primary" name="action" value="confirm">Confirm</button></form>
          <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/><button className="button button-secondary" name="action" value="decline">Decline</button></form>
        </>}
        {(a.status === "scheduled" || a.status === "requested" && isCustomer) && <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/>{customerView && <input type="hidden" name="view" value="customer"/>}<button className="button button-secondary" name="action" value="cancel">Cancel appointment</button></form>}
        {isDirect&&a.status === "scheduled" && isProvider && <form action={manageVeterinarianAppointment}><input type="hidden" name="appointment_id" value={a.id}/><button className="button button-secondary" name="action" value="complete">Mark completed</button></form>}
        {isDirect&&a.status === "scheduled" && isProvider && <form action={manageVeterinarianAppointment} className="va-reschedule-form"><input type="hidden" name="appointment_id" value={a.id}/><label>New date<input type="date" name="starts_on" required/></label><label>New time (PKT)<input type="time" name="starts_at" required/></label><button className="button button-secondary" name="action" value="reschedule">Reschedule</button><small>The system checks your schedule and other bookings before saving.</small></form>}
        {!customerView&&a.clinic_id&&<Link href={`/dashboard/clinics/${a.clinic_id}?section=appointments`}>Open clinic workspace</Link>}
      </div>}
    </article>;
  };
  return <main className="section vet-appointment-workspace"><div className="shell">
    <Link href={customerView ? "/dashboard/customer" : "/dashboard"}>Back to workspace</Link><h1>{customerView ? "My appointments as a customer" : "Veterinarian appointments"}</h1>
    <p>{customerView ? "Only requests you made as a customer are shown here. Times use Pakistan Standard Time." : "Independent appointment requests and bookings across online, home visit and farm visit services. All displayed times use Pakistan Standard Time."}</p>
    {!customerView && <div className="card-actions"><Link className="button button-secondary" href="/dashboard/consultation">Manage appointment hours</Link><Link className="button button-secondary" href="/dashboard/clinics">Clinic appointments</Link></div>}
    {params.saved === "1" && <p role="status">Appointment updated.</p>}
    {params.error && <p role="alert">The appointment could not be updated. It may have changed, no longer fit your schedule, or you may not have permission to manage it.</p>}
    {error ? <section className="backend-form-card"><p role="alert">Appointments are temporarily unavailable. Please retry.</p></section> : <>
      <section className="va-calendar-section"><h2>Shared appointment calendar</h2><p>Only appointments visible to your account are shown. Times use Pakistan Standard Time.</p>
        <nav className="va-calendar-nav" aria-label="Calendar week"><Link href={calendarHref(plusDays(selectedWeek,-7))}>Previous week</Link><strong>{selectedWeek} to {plusDays(selectedWeek,6)}</strong><Link href={calendarHref(weekAfter)}>Next week</Link></nav>
        {weekError?<p role="alert">Calendar is temporarily unavailable.</p>:<div className="va-calendar-grid">{days.map(day=>{const items=calendarAppointments.filter(a=>pktDate(new Date(a.starts_at))===day);return <section className="va-calendar-day" key={day}><h3>{new Date(`${day}T12:00:00+05:00`).toLocaleDateString("en-PK",{weekday:"short",day:"numeric",month:"short",timeZone:"Asia/Karachi"})}</h3>{items.length?items.map(a=><div className="va-calendar-event" key={a.id}><strong>{new Date(a.starts_at).toLocaleTimeString("en-PK",{timeZone:"Asia/Karachi",hour:"2-digit",minute:"2-digit",hourCycle:"h23"})}</strong><span>{a.clinic_id?"Clinic visit":a.booking_mode.replaceAll("_"," ")}</span><span className={`va-event-status va-${a.status}`}>{a.status}</span></div>):<p className="va-calendar-empty">No appointments</p>}</section>})}</div>}
      </section>
      {!customerView && <section><h2>Incoming requests{incoming.length ? ` (${incoming.length})` : ""}</h2>{incoming.length ? <div className="feature-columns">{incoming.map(renderCard)}</div> : <p>No new appointment requests.</p>}</section>}
      <section><h2>Requests you sent{outgoing.length ? ` (${outgoing.length})` : ""}</h2>{outgoing.length ? <div className="feature-columns">{outgoing.map(renderCard)}</div> : <p>No requests awaiting a response.</p>}</section>
      <section><h2>Upcoming appointments</h2>{active.length ? <div className="feature-columns">{active.map(renderCard)}</div> : <p>No active appointments.</p>}</section>
      <details><summary>Past and closed requests ({history.length})</summary>{history.length ? <div className="feature-columns">{history.map(renderCard)}</div> : <p>No past appointments.</p>}</details>
    </>}
  </div></main>;
}

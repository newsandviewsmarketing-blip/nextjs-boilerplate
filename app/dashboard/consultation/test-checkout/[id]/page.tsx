import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isSyntheticCheckoutPreview } from "@/lib/synthetic-checkout-preview";
import { TestCheckoutRefresh } from "./TestCheckoutRefresh";
import { animalHistoryPreviewEnabled } from "@/lib/animal-history-preview";
import { linkRegisteredTestAnimal } from "./animal-actions";

export const dynamic = "force-dynamic";
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const messages: Record<string,string> = {
  awaiting_payment_test: "Time held. Awaiting verified test payment.",
  awaiting_doctor_test: "Test payment verified. Awaiting the doctor’s approval.",
  confirmed_test: "The doctor confirmed this test appointment.",
  closed_test: "This test appointment is closed.",
  expired_test: "The hold expired. Select a new time; late test payment needs review.",
};
const money=new Intl.NumberFormat("en-PK",{style:"currency",currency:"PKR"});
const time=new Intl.DateTimeFormat("en-PK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Karachi"});

export default async function TestCheckoutPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{link?:string}>}) {
  const {id}=await params;
  if(!isSyntheticCheckoutPreview()||!idPattern.test(id)) notFound();
  const identity=await getCurrentIdentity();
  if(!identity) redirect(`/login?next=${encodeURIComponent(`/dashboard/consultation/test-checkout/${id}`)}`);
  const db=await createClient();
  const {data,error}=await db.rpc("get_synthetic_checkout_status",{p_id:id});
  if(error) return <main className="section"><div className="shell">
    <h1>Test checkout</h1><p role="alert">Status could not be loaded. Try again later.</p>
    <Link href="/dashboard/appointments">My appointments</Link>
  </div></main>;
  const checkout=(data as {status:string;fee_paisa:number;hold_until:string;animal_name:string}[]|null)?.[0];
  if(!checkout||!messages[checkout.status]) notFound();
  const query=await searchParams;
  const animals=animalHistoryPreviewEnabled()?await db.rpc('get_my_test_checkout_animals',{p_appointment:id}):null;
  const candidates=(animals?.data??[]) as {id:string;name:string;birth_date:string|null;is_linked:boolean}[];
  const linked=candidates.find(a=>a.is_linked);
  return <main className="section"><div className="shell">
    <h1>Test checkout</h1>
    <p role="status">{messages[checkout.status]}</p>
    <p>Animal: {checkout.animal_name}. Test amount: {money.format(Number(checkout.fee_paisa)/100)}.</p>
    {checkout.status.startsWith("awaiting_") && <p>Hold expires {time.format(new Date(checkout.hold_until))} (PKT).</p>}
    <p>No funds have been collected. Never upload a real bank document here.</p>
    {query.link==="error" && <p role="alert">The matching animal could not be linked.</p>}
    {linked ? <p><Link href={`/dashboard/clinical/${linked.id}`}>View this animal’s private booking history</Link></p> :
      candidates.length>0 && <form action={linkRegisteredTestAnimal} className="backend-form-card">
        <input type="hidden" name="booking_id" value={id}/>
        <label>Match your registered animal <select name="animal_id" required defaultValue="">
          <option value="" disabled>Select an animal</option>
          {candidates.map(a=><option key={a.id} value={a.id}>{a.name} · {a.birth_date??"Birth date not recorded"} · {a.id.slice(-8)}</option>)}
        </select></label>
        <button className="button button-secondary" type="submit">Link animal to this test booking</button>
      </form>}
    <TestCheckoutRefresh pending={checkout.status.startsWith("awaiting_")} />
    <Link href="/dashboard/appointments">My appointments</Link>
  </div></main>;
}

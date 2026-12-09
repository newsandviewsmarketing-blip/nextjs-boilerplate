import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { acceptanceId, productionEmailEnabled } from "@/lib/notification-delivery";

type NotificationInput = { userId: string; eventRef: string; decision?: "approved" | "rejected" };
type MailStatus = "accepted" | "unavailable" | "disabled" | "ineligible";
function configuration() {
  if (!productionEmailEnabled(process.env.VERCEL_ENV)) return null;
  const key=process.env.RESEND_API_KEY, from=process.env.VETCONNECT_NOTIFICATION_FROM;
  const dbUrl=process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const base=process.env.VETCONNECT_APP_URL||process.env.NEXT_PUBLIC_SITE_URL;
  if (!key||!from||!dbUrl||!serviceKey||!base) return null;
  try {
    const u=new URL(base);
    if (u.protocol!=="https:" || u.username || u.password) return null;
    return {key,from,dbUrl,serviceKey,base:u.origin};
  } catch { return null; }
}
type Config = NonNullable<ReturnType<typeof configuration>>;
async function send(config: Config, to: string, subject: string, text: string, eventKey: string): Promise<MailStatus> {
  try {
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",headers:{Authorization:`Bearer ${config.key}`,"Content-Type":"application/json","Idempotency-Key":createHash("sha256").update(eventKey).digest("hex")},
      body:JSON.stringify({from:config.from,to:[to],subject,text}),signal:AbortSignal.timeout(8000),
    });
    if(response.ok && acceptanceId(await response.json())) return "accepted";
    console.warn("Registration notification not accepted",response.status);
  } catch { console.warn("Registration notification request unavailable"); }
  return "unavailable";
}
async function verifiedRecipient(config: Config, userId: string): Promise<string|null> {
  const db=createClient(config.dbUrl,config.serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const [account,profile]=await Promise.all([db.auth.admin.getUserById(userId),db.from("profiles").select("account_status").eq("id",userId).maybeSingle()]);
  if(account.error||profile.error) throw new Error("Recipient lookup unavailable");
  const user=account.data.user;
  return user?.email_confirmed_at && user.email && profile.data?.account_status==="active" ? user.email : null;
}
async function notify(input: NotificationInput, submitted: boolean): Promise<MailStatus> {
  if(!productionEmailEnabled(process.env.VERCEL_ENV)) return "disabled";
  const config=configuration();
  if(!config||!input.eventRef){console.warn("Registration notification configuration or event reference missing");return "unavailable";}
  try {
    const recipient=await verifiedRecipient(config,input.userId);
    if(!recipient)return "ineligible";
    const eventKey=`registration:${input.userId}:${input.eventRef}:${submitted?"submitted":input.decision}`;
    const subject=submitted?"Your VetConnect application is saved":input.decision==="approved"?"Your VetConnect application is approved":"Your VetConnect application needs attention";
    const text=`${subject}. Sign in to view the current status and any reviewer instructions: ${config.base}/register/status. Do not send identity documents by email.`;
    const admin=process.env.VETCONNECT_ADMIN_EMAIL;
    // Independent requests: a failed admin notice must not prevent the user's notice.
    const [result]=await Promise.all([
      send(config,recipient,subject,text,eventKey+":user"),
      submitted&&admin?send(config,admin,"New VetConnect registration awaiting review",`A registration was submitted. Review it securely: ${config.base}/admin/reviews`,eventKey+":admin"):Promise.resolve("disabled"),
    ]);
    return result;
  } catch { console.warn("Registration recipient verification unavailable");return "unavailable"; }
}
export async function notifyRegistrationSubmitted(input: NotificationInput) { return notify(input,true); }
export async function notifyRegistrationDecision(input: NotificationInput) { return notify(input,false); }

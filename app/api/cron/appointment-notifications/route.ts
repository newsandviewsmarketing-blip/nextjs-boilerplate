import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;

export async function GET(request:Request){
  const secret=process.env.CRON_SECRET;
  const actual=request.headers.get("authorization")??"";
  const expected="Bearer "+secret;
  if(!secret||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected))){
    return Response.json({error:"Unauthorized"},{status:401});
  }
  if(process.env.VERCEL_ENV!=="production")return Response.json({error:"Appointment email delivery is disabled outside production"},{status:409});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiKey=process.env.RESEND_API_KEY;
  const from=process.env.VETCONNECT_NOTIFICATION_FROM;
  const base=process.env.VETCONNECT_APP_URL||process.env.NEXT_PUBLIC_SITE_URL;
  if(!url||!serviceKey||!apiKey||!from||!base)return Response.json({error:"Appointment notification service is not configured"},{status:503});
  let baseUrl:string;
  try{const parsed=new URL(base);if(parsed.protocol!=="https:")throw new Error();baseUrl=parsed.origin;}catch{return Response.json({error:"Configure the HTTPS application URL"},{status:503});}
  const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:messages,error}=await db.rpc("claim_appointment_notification_batch",{p_limit:5});
  if(error)return Response.json({error:"Appointment notification queue is unavailable"},{status:503});
  let sent=0,failed=0;
  for(const message of messages??[]){
    let providerId:string|null=null;
    let failure:string|null=null;
    try{
      const response=await fetch("https://api.resend.com/emails",{
        method:"POST",
        headers:{Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json","Idempotency-Key":message.idempotency_key},
        body:JSON.stringify({from,to:[message.recipient_email],subject:message.subject,text:`${message.body_text}\n\nOpen your VetConnect appointment workspace: ${baseUrl}/dashboard/appointments`}),
        signal:AbortSignal.timeout(10000),
      });
      if(!response.ok)failure=`Email provider returned HTTP ${response.status}`;
      else {const result=await response.json() as {id?:string};providerId=result.id??null;}
    }catch{failure="Email provider request failed";}
    const {error:finishError}=await db.rpc("finish_appointment_notification",{
      p_id:message.id,p_provider_message_id:providerId,p_error:failure,
    });
    if(finishError)failed++;else if(failure)failed++;else sent++;
  }
  return Response.json({claimed:messages?.length??0,sent,failed},{headers:{"Cache-Control":"no-store"}});
}

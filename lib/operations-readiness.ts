/** Read-only presence checks. Call only on the server after authorization.
 * Never return actual secret values, credentials or addresses. */
export function notificationConfigurationChecks(env: Readonly<Record<string,string|undefined>>) {
 const present=(value:string|undefined)=>Boolean(value?.trim());
 const httpsOrigin=(value:string|undefined)=>{
  try{const u=new URL(value??"");return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}
 };
 return [
  {name:"Supabase API URL",ready:httpsOrigin(env.NEXT_PUBLIC_SUPABASE_URL)},
  {name:"Server database credential",ready:present(env.SUPABASE_SERVICE_ROLE_KEY)},
  {name:"Email provider credential",ready:present(env.RESEND_API_KEY)},
  {name:"Notification sender",ready:present(env.VETCONNECT_NOTIFICATION_FROM)},
  {name:"Administrator notification recipient",ready:present(env.VETCONNECT_ADMIN_EMAIL)},
  {name:"HTTPS application URL",ready:httpsOrigin(env.VETCONNECT_APP_URL||env.NEXT_PUBLIC_SITE_URL)},
  {name:"Scheduled worker credential",ready:present(env.CRON_SECRET)},
  {name:"Production outbound email environment",ready:env.VERCEL_ENV==="production"},
 ];
}

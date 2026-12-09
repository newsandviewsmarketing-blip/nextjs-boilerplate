/** Shared public discovery rules; no session or private data is needed. */
export function pakistanDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type)?.value).join('-');
}
export function isOpenJob(deadline: string | null | undefined, today = pakistanDate()): boolean {
  return !deadline || (/^\d{4}-\d{2}-\d{2}$/.test(deadline) && deadline >= today);
}
export function publicIndexPath(prefix: string, value: unknown): string | null {
  return typeof value==='string' && /^[a-zA-Z0-9_-]{1,200}$/.test(value) && !value.startsWith('sample-') ? prefix+encodeURIComponent(value):null;
}

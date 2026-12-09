type AuthLinkOrigins = { productionUrl?: string; deploymentUrl?: string; branchUrl?: string; isPreview?: boolean; isDevelopment?: boolean };
const fallback = "/dashboard";
function httpsOrigin(value?: string, local = false) {
  if (!value) return undefined;
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    const localHost = local && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    return (url.protocol === "https:" || localHost) && !url.username && !url.password ? url.origin : undefined;
  } catch { return undefined; }
}
export function safeAuthNext(value?: string | null) {
  if (!value || value.length > 2048 || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const origin = 'https://vetconnect.invalid';
    const url = new URL(value, origin);
    if (url.origin !== origin) return fallback;
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(path)) return fallback;
    // Existing public application/booking routes and authenticated workspaces.
    const roots = ['/dashboard','/admin','/career','/register/complete','/register/status','/vets','/clinics','/jobs','/marketplace','/labs','/update-password'];
    if (!roots.some(root => path === root || path.startsWith(root+'/'))) return fallback;
    return url.pathname+url.search+url.hash;
  } catch { return fallback; }
}
export function authEmailCallback(originHeader: string | null, config: AuthLinkOrigins, next?: string | null) {
  // Preview must never fall back to the production project callback.
  const allowed = (config.isPreview
    ? [httpsOrigin(config.deploymentUrl), httpsOrigin(config.branchUrl)]
    : config.isDevelopment
      ? [httpsOrigin(config.productionUrl, true)]
      : [httpsOrigin(config.productionUrl), "https://www.vetconnect.com.pk", "https://vetconnect.com.pk"])
    .filter((origin): origin is string => Boolean(origin));
  const origin = allowed.find(candidate => candidate === originHeader) ?? allowed[0];
  if (!origin) return undefined;
  const url = new URL('/auth/confirm', origin);
  const destination = safeAuthNext(next);
  if (destination !== fallback) url.searchParams.set('next', destination);
  return url.toString();
}
export function otpEmailError(error: { code?: string; message: string; status?: number }) {
  if (error.code === "over_email_send_rate_limit" || error.status === 429) {
    return "Too many verification emails were requested. Use the latest unused link or code in your inbox. If it no longer works, wait before requesting another email.";
  }
  return "The email request could not be completed. Check your email address and try again later. Contact VetConnect support if the problem continues.";
}

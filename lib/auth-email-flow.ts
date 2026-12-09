type AuthLinkOrigins = { productionUrl?: string; deploymentUrl?: string; branchUrl?: string; isPreview?: boolean };

function httpsOrigin(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    return url.protocol === "https:" && !url.username && !url.password ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

export function authEmailCallback(originHeader: string | null, config: AuthLinkOrigins) {
  const allowed = (config.isPreview
    ? [httpsOrigin(config.deploymentUrl), httpsOrigin(config.branchUrl)]
    : [httpsOrigin(config.productionUrl), "https://www.vetconnect.com.pk", "https://vetconnect.com.pk"])
    .filter((origin): origin is string => Boolean(origin));
  const origin = allowed.find(candidate => candidate === originHeader) ?? allowed[0];
  return origin ? new URL("/auth/confirm", origin).toString() : undefined;
}

export function otpEmailError(error: { code?: string; message: string; status?: number }) {
  if (error.code === "over_email_send_rate_limit" || error.status === 429) {
    return "Too many verification emails were requested. Use the latest unused link or code in your inbox. If it no longer works, wait before requesting another email.";
  }
  return error.message;
}

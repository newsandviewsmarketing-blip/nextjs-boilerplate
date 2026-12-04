export function isSyntheticCheckoutPreview() {
  return process.env.VETCONNECT_SYNTHETIC_CHECKOUT === "1" &&
    (process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development");
}

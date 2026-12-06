import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  // Next.js embeds direct NEXT_PUBLIC_* references in the browser bundle.
  // Do not import the server config, which reads node:process.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publishableKey) {
    throw new Error("The secure upload service is temporarily unavailable. Please try again later with the same account.");
  }

  return createBrowserClient(url, publishableKey);
}

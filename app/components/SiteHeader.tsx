import Link from "next/link";
import Image from "next/image";
import MobileNav from "./MobileNav";
import { getCurrentIdentity } from "@/lib/auth";
import { signOutAction } from "@/app/auth/actions";
import FormSubmitButton from "./FormSubmitButton";

const navItems = [
  ["Find a Vet", "/vets"],
  ["Clinics", "/clinics"],
  ["Diagnostic Labs", "/labs"],
  ["Marketplace", "/marketplace"],
  ["Jobs", "/jobs"],
  ["Learn", "/learn"],
  ["Companies", "/companies"],
  ["Professionals", "/professionals"],
] as const;

export default async function SiteHeader() {
  const identity = await getCurrentIdentity();
  const accountLabel = identity ? identity.profile?.full_name?.trim() || "My account" : null;

  return (
    <header className="site-header">
      <div className="shell header-row">
        <Link className="brand" href="/" aria-label="VetConnect home">
          <Image
            src="/vetconnect-logo.png"
            alt="VetConnect"
            width={831}
            height={274}
            priority
            unoptimized
          />
        </Link>

        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(([label, href]) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}

          <a
            href="https://vetnewsandviews.com"
            target="_blank"
            rel="noreferrer"
          >
            VNV News
          </a>
        </nav>

        <div className="header-actions">
          {accountLabel ? (
            <>
            <Link
              className="button button-small button-primary header-account-button"
              href="/dashboard"
              aria-label={`${accountLabel}, signed in. Open dashboard`}
              title={accountLabel}
            >
              <span dir="auto">{accountLabel}</span>
            </Link>
            <form action={signOutAction} className="header-signout-form"><FormSubmitButton className="button button-small button-secondary header-signout-button" pendingLabel="Signing out...">Sign out</FormSubmitButton></form>
            </>
          ) : (
            <>
              <Link className="text-link" href="/login">
                Sign in
              </Link>

              <Link
                className="button button-small button-primary"
                href="/register"
              >
                Join VetConnect
              </Link>
            </>
          )}
        </div>

       <MobileNav items={navItems} accountLabel={accountLabel} />
      </div>
    </header>
  );
}

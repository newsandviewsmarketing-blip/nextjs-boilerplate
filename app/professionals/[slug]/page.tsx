import styles from "../professionals.module.css";
import VetVerificationBadges from "../../components/VetVerificationBadges";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import ProfilePhoto from "../../components/ProfilePhoto";
import { initials } from "@/lib/directories";
import { formatDate, loadProfessional } from "./public-profile";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const pageData = await loadProfessional(slug);
  const profile = pageData?.profile;
  if (!profile) return { title: "Professional Profile" };
  return {
    title: `${profile.full_name} | ${profile.professional_type} in ${profile.city || "Pakistan"}`,
    description: profile.public_summary || profile.headline || `${profile.full_name} is listed on VetConnect Pakistan as ${profile.professional_type}.`,
    alternates: { canonical: `/professionals/${slug}` },
    robots: profile.is_sample || pageData?.nonClinicalException ? { index: false, follow: true } : undefined,
  };
}

export default async function ProfessionalDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pageData = await loadProfessional(slug);
  if (!pageData) notFound();
  const { profile, education, experience, credentials } = pageData;
  if (pageData.nonClinicalException) return (
    <main>
      <SiteHeader />
      <section className="section"><div className="shell">
        <span className="section-kicker">NON-CLINICAL PROFESSIONAL</span>
        <h1>{profile.full_name}<VetVerificationBadges profileVerified={profile.profile_verified} /></h1>
        <p>Vet‑Connect reviewed this professional listing only. It does not show a verified PVMC credential or offer treatment or clinical appointments.</p>
        <Link href="/professionals">Back to professionals</Link>
      </div></section>
      <SiteFooter />
    </main>
  );

  const cvHref = `/professionals/${encodeURIComponent(profile.slug)}/cv`;

  return (
    <main>
      <SiteHeader />
      <section className="page-hero professional-public-hero">
        <div className={"shell " + styles.detailHero}>
          <Link href={cvHref} target="_blank" rel="noopener noreferrer" className={styles.detailPhoto} aria-label={`Open ${profile.full_name}’s CV in a new tab`}>
            <ProfilePhoto imageUrl={profile.image_url} name={profile.full_name} fallback={initials(profile.full_name)} />
          </Link>
          <div>
            <span className="section-kicker">{profile.is_sample ? "SAMPLE PROFESSIONAL PROFILE" : "VETCONNECT PROFESSIONAL"}</span>
            <h1>{profile.full_name}<VetVerificationBadges profileVerified={profile.profile_verified} /></h1>
            {profile.years_experience > 0 && <p className={styles.experience}>{profile.years_experience} {profile.years_experience === 1 ? "year" : "years"} of experience</p>}
            {(profile.city || profile.tehsil || profile.district || profile.province) && <p className={styles.location}>
              {profile.city ? <Link href={"/professionals?" + new URLSearchParams({ city: profile.city })}>{profile.city}</Link>
                : profile.tehsil || profile.district || profile.province}
            </p>}
            {education[0]?.degree && <p className={styles.degree}>{education[0].degree}</p>}
            <p>{profile.headline || profile.professional_type}</p>
            {profile.is_sample && <p role="status"><strong>Demo data only.</strong> This fictional profile illustrates the public fields and does not represent a verified person.</p>}
            <div className="profile-chips">
              <span>{profile.professional_type}</span>
              <Link href={cvHref} target="_blank" rel="noopener noreferrer">Open shareable CV ↗</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section compact-section">
        <div className={"shell professional-public-layout " + styles.detailContent}>
          <aside className="professional-public-sidebar">
            <article>
              <span className="section-kicker">CURRENT ROLE</span>
              <h3>{profile.current_position || "Professional role not listed"}</h3>
              <p>{profile.organization_name || "Organization not listed"}</p>
            </article>
            <article>
              <span className="section-kicker">LOCATION</span>
             <p>
  {[
    ...new Set(
      [profile.city, profile.tehsil, profile.district, profile.province]
        .filter((value): value is string => Boolean(value))
        .map((value) => value.trim())
    ),
  ].join(", ") || "Pakistan"}
</p>
            </article>
            <article>
              <span className="section-kicker">SKILLS</span>
              {profile.skills.length ? <div className="profile-chips">{profile.skills.map((item) => <span key={item}>{item}</span>)}</div> : <p>No public skills listed.</p>}
            </article>
          </aside>

          <div className="professional-public-main">

            <article className="professional-timeline-card">
              <span className="section-kicker">EXPERIENCE</span>
              <h2>Professional experience</h2>
              {experience.length === 0 ? <p>{profile.years_experience > 0 ? "Detailed work history has not been published." : "No public experience records."}</p> : <div className="public-timeline-list">{experience.map((row) => <div key={row.id}><h3>{row.designation}</h3><p><b>{row.organization_name}</b></p><p>{formatDate(row.start_date)}{row.start_date ? " – " : ""}{row.is_current ? "Present" : formatDate(row.end_date)}</p>{row.responsibilities && <p>{row.responsibilities}</p>}{row.organization_source === "verified_membership" && <span className="status-pill status-approved">Verified organization link</span>}</div>)}</div>}
            </article>

            <article className="professional-timeline-card">
              <span className="section-kicker">EDUCATION</span>
              <h2>Education</h2>
              {education.length === 0 ? <p>No public education records.</p> : <div className="public-timeline-list">{education.map((row) => <div key={row.id}><h3>{row.degree}</h3><p><b>{row.institution || "Institution not listed"}</b></p>{row.field_of_study && <p>{row.field_of_study}</p>}<p>{formatDate(row.start_date)}{row.start_date ? " – " : ""}{row.is_current ? "Present" : formatDate(row.end_date)}</p></div>)}</div>}
            </article>

            <article className="professional-timeline-card">
              <span className="section-kicker">ABOUT</span>
              <h2>Professional summary</h2>
              <p>{profile.public_summary || profile.headline || "No public professional summary has been added yet."}</p>
            </article>

            <article className="professional-timeline-card">
              <span className="section-kicker">{profile.is_sample ? "EXAMPLE CREDENTIALS" : "VERIFIED CREDENTIALS"}</span>
              <h2>Licences and credentials</h2>
              {credentials.length === 0 ? <p>No public verified credentials.</p> : <div className="public-timeline-list">{credentials.map((row) => <div key={row.id}><h3>{row.credential_type}</h3><p>{row.issuing_authority || "Issuing authority not listed"}</p>{row.credential_number && <p>Reference: {row.credential_number}</p>}<span className={"status-pill" + (profile.is_sample ? "" : " status-approved")}>{profile.is_sample ? "Example credential" : "Verified"}</span></div>)}</div>}
            </article>

            <div className="card-actions">
              <Link className="button button-primary" href="/login?next=/dashboard">Connect through VetConnect</Link>
              <Link className="button button-secondary" href="/professionals">Back to directory</Link>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}

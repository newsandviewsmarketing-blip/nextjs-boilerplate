import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProfilePhoto from "../../../components/ProfilePhoto";
import { initials } from "@/lib/directories";
import { formatDate, loadProfessional } from "../public-profile";
import CvActions from "./CvActions";
import { absoluteUrl, seoDescription } from "@/lib/seo";
import styles from "./public-cv.module.css";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadProfessional(slug);
  const robots = { index: false, follow: true };
  if (!data || data.nonClinicalException) return { title: "Professional CV", robots };
  const title = `${data.profile.full_name} | VetConnect Professional CV`;
  const description = seoDescription(data.profile.headline, "Professional CV shared from VetConnect Pakistan.");
  const path = `/professionals/${encodeURIComponent(data.profile.slug)}/cv`;
  return {
    title, description, robots,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "VetConnect Pakistan", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

function dates(start: string | null, end: string | null, current: boolean) {
  return [formatDate(start), current ? "Present" : formatDate(end)].filter(Boolean).join(" – ");
}

export default async function PublicCvPage({ params }: { params: Promise<{ slug: string }> }) {
  const data = await loadProfessional((await params).slug);
  if (!data || data.nonClinicalException) notFound();
  const { profile } = data;
  const education = data.education.filter(row => row.degree?.trim());
  const experience = data.experience.filter(row => row.designation?.trim());
  const credentials = data.credentials.filter(row => row.credential_type?.trim());
  const title = profile.headline?.trim() || profile.professional_type?.trim();
  const location = [...new Set([profile.city, profile.district, profile.province]
    .map(value => value?.trim()).filter(Boolean))].join(", ");
  const shareUrl = absoluteUrl(`/professionals/${encodeURIComponent(profile.slug)}/cv`);
  const skills = [...new Set((profile.skills ?? []).map(skill => skill.trim()).filter(Boolean))];

  return <main className={styles.page}>
    <nav className={styles.toolbar} aria-label="CV actions">
      <Link href={`/professionals/${encodeURIComponent(profile.slug)}`}>Back to profile</Link>
      <div><CvActions shareUrl={shareUrl} name={profile.full_name} /></div>
    </nav>

    <article className={styles.sheet}>
      <header className={styles.hero}>
        <div>
          <Link href="/"><Image src="/vetconnect-logo.png" alt="VetConnect" width={140} height={46} unoptimized /></Link>
          {profile.is_sample && <p className={styles.eyebrow}>Sample profile</p>}
          <h1>{profile.full_name}</h1>
          {title && <p className={styles.role}>{title}</p>}
          {(profile.current_position?.trim() || profile.organization_name?.trim()) && <p>
            {[profile.current_position, profile.organization_name].map(value => value?.trim()).filter(Boolean).join(" · ")}
          </p>}
          {location && <p>{location}</p>}
          {profile.years_experience > 0 && <p className={styles.years}>{profile.years_experience} {profile.years_experience === 1 ? "year" : "years"} of experience</p>}
        </div>
        <div className={styles.portrait}>
          <ProfilePhoto imageUrl={profile.image_url} name={profile.full_name} fallback={initials(profile.full_name)} />
        </div>
      </header>

      {(profile.public_summary?.trim() || education.length > 0 || experience.length > 0 || credentials.length > 0 || skills.length > 0) && <div className={styles.body}>
        {profile.public_summary?.trim() && <section><h2>Professional summary</h2><p>{profile.public_summary}</p></section>}
        {education.length > 0 && <section><h2>Education</h2><ul className={styles.columns}>
          {education.map(row => <li key={row.id}><h3>{row.degree}</h3>
            {row.institution?.trim() && <p>{row.institution}</p>}
            {row.field_of_study?.trim() && <p>{row.field_of_study}</p>}
            {dates(row.start_date, row.end_date, row.is_current) && <small>{dates(row.start_date, row.end_date, row.is_current)}</small>}
          </li>)}
        </ul></section>}
        {experience.length > 0 && <section><h2>Professional experience</h2><ul>
          {experience.map(row => <li key={row.id}><h3>{row.designation}</h3>
            {row.organization_name?.trim() && <p>{row.organization_name}</p>}
            {dates(row.start_date, row.end_date, row.is_current) && <small>{dates(row.start_date, row.end_date, row.is_current)}</small>}
            {row.responsibilities?.trim() && <p>{row.responsibilities}</p>}
          </li>)}
        </ul></section>}
        {credentials.length > 0 && <section><h2>{profile.is_sample ? "Example credentials" : "Verified credentials"}</h2><ul className={styles.columns}>
          {credentials.map(row => <li key={row.id}><h3>{row.credential_type}</h3>
            {row.issuing_authority?.trim() && <p>{row.issuing_authority}</p>}
          </li>)}
        </ul></section>}
        {skills.length > 0 && <section><h2>Skills and expertise</h2><ul className={styles.skills}>
          {skills.map(skill => <li key={skill}>{skill}</li>)}
        </ul></section>}
      </div>}
      <footer className={styles.attribution}>Professional CV shared from <Link href="/">VetConnect Pakistan</Link></footer>
    </article>
  </main>;
}

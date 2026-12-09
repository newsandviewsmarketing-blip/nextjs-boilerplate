import VetVerificationBadges from "../components/VetVerificationBadges";
import styles from "./professionals.module.css";
import { canonicalCity, uniqueCities, matchesCity } from "@/lib/city-normalization";
import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import ProfilePhoto from "../components/ProfilePhoto";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { initials, type PublicProfessional } from "@/lib/directories";

export const metadata: Metadata = { title: "Veterinary & Animal Health Professionals", description: "Discover veterinary and allied animal-health professionals across Pakistan.", alternates: { canonical: "/professionals" } };
export const dynamic = "force-dynamic";

async function loadProfessionals(): Promise<PublicProfessional[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const select="user_id, slug, full_name, professional_type, headline, current_position, organization_name, city, province, district, tehsil, public_summary, years_experience, skills, profile_verified, image_url, address, google_maps_url";
  const [account,managed]=await Promise.all([
    supabase.from("public_professionals").select(select).order("full_name"),
    supabase.from("public_managed_professionals").select(select).order("full_name"),
  ]);
  const rows=[...(account.data??[]),...(managed.data??[])] as PublicProfessional[];
  return [...new Map(rows.filter(row=>row.profile_verified && !row.is_sample).map(row=>[row.slug,row])).values()];
}

export default async function ProfessionalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; city?: string }>;
}) {
  const params = await searchParams;
  const professionals = await loadProfessionals();
  const query = params.q?.trim().toLowerCase() ?? "";
  const visible = professionals.filter(profile => {
    const type = params.type?.toLowerCase();
    const keywords = [profile.full_name, profile.professional_type, profile.headline,
      profile.current_position, profile.organization_name, profile.city, ...profile.skills].join(" ").toLowerCase();
    const specialties = [profile.professional_type, profile.headline, ...profile.skills].join(" ").toLowerCase();
    return (!query || keywords.includes(query))
      && (!type || type === "all professional types" || specialties.includes(type))
      && matchesCity(profile.city, params.city);
  });
  const types = [...new Set(professionals.map(profile => profile.professional_type))].sort();
  const cities = uniqueCities(professionals.map(profile => profile.city));
  const selectedCity = cities.find(city => params.city && matchesCity(city, params.city)) ?? "";
  const selectedType = types.find(type => type.toLowerCase() === params.type?.toLowerCase()) ?? "";

  return <main>
    <SiteHeader />
    <section className="page-hero"><div className="shell">
      <span className="section-kicker">PROFESSIONAL DIRECTORY</span>
      <h1>Find animal-health professionals</h1>
      <p>Find veterinarians, nutritionists, researchers and other professionals by experience, role or city.</p>
      <div className="hero-actions">
        <Link className="button button-primary" href="/register?role=professional#registration">Create professional profile</Link>
        <Link className="button button-secondary" href="/vets">Find a veterinarian</Link>
        <Link className="button button-secondary" href="/demo">View demo profiles</Link>
      </div>
    </div></section>
    <section className="section compact-section"><div className="shell">
      <form className={styles.search} method="get" aria-label="Filter professional profiles">
        <label>Search<input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Name, role or skill" /></label>
        <label>Professional type<select name="type" defaultValue={selectedType}>
          <option value="">All types</option>{types.map(type => <option key={type}>{type}</option>)}
        </select></label>
        <label>City<select name="city" defaultValue={selectedCity}>
          <option value="">All cities</option>{cities.map(city => <option key={city}>{city}</option>)}
        </select></label>
        <button className="button button-primary" type="submit">Search</button>
      </form>
      <div className={styles.results}>
        <h2>{visible.length} {visible.length === 1 ? "professional profile" : "professional profiles"}</h2>
        {(params.q || selectedCity || selectedType) && <Link href="/professionals">Clear filters</Link>}
      </div>
      {visible.length === 0 ? <div className="empty-state">
        <h3>No profiles match your search</h3><Link href="/professionals">Browse all professionals</Link>
      </div> : <div className={styles.grid}>
        {visible.map(profile => {
          const href = "/professionals/" + encodeURIComponent(profile.slug);
          const photoOpensCv = !/^nonclinical-[0-9a-f-]{36}$/i.test(profile.slug);
          const city = canonicalCity(profile.city);
          const location = city || profile.tehsil || profile.district || profile.province;
          const role = profile.current_position || profile.headline || profile.professional_type;
          return <article key={profile.slug} className={styles.card}>
            <div className={styles.identity}>
              <Link href={photoOpensCv ? `${href}/cv` : href}
                target={photoOpensCv ? "_blank" : undefined} rel={photoOpensCv ? "noopener noreferrer" : undefined}
                className={styles.photo}
                aria-label={photoOpensCv ? `Open CV for ${profile.full_name} in a new tab` : `View profile for ${profile.full_name}`}>
                <ProfilePhoto imageUrl={profile.image_url} name={profile.full_name} fallback={initials(profile.full_name)} />
              </Link>
              <div className={styles.identityText}>
                <h3><Link href={href} title={profile.full_name}>{profile.full_name}</Link></h3>
                <VetVerificationBadges profileVerified={profile.profile_verified} />
              </div>
            </div>
            <p className={styles.role} title={role}>{role}</p>
            <div className={styles.cardFacts}>
              {location && <p className={styles.location} title={[location, city && profile.province !== city ? profile.province : null].filter(Boolean).join(", ")}>
                {city ? <Link href={"/professionals?" + new URLSearchParams({ city })}>{city}</Link> : location}
                {city && profile.province && profile.province !== city && <>, {profile.province}</>}
              </p>}
              {profile.years_experience > 0 && <p className={styles.experience}>{profile.years_experience} {profile.years_experience === 1 ? "year" : "years"} of experience</p>}
            </div>
            <div className={styles.cardActions}>
              <Link className={styles.profileLink} href={href}>View profile</Link>
              {photoOpensCv && <Link className={styles.profileLink} href={`${href}/cv`} target="_blank" rel="noopener noreferrer">Open CV <span aria-hidden="true">↗</span></Link>}
            </div>
          </article>;
        })}
      </div>}
    </div></section>
    <SiteFooter />
  </main>;
}

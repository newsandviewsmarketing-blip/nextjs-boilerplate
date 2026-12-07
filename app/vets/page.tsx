import { getCurrentIdentity } from "@/lib/auth";
import { groupNearbyVets } from "@/lib/nearby-veterinarians";
import { PublicContactLinks } from "../components/ExternalLinks";
import {publicConsultations} from "@/lib/consultation/public";
import { uniqueCities, matchesCity } from "@/lib/city-normalization";
import type { Metadata } from "next";
import Link from "next/link";
import "../components/people-directory.css";

import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import VetVerificationBadges from "../components/VetVerificationBadges";
import styles from "./[id]/vet-profile.module.css";
import ProfilePhoto from "../components/ProfilePhoto";

import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  initials,
  type PublicVeterinarian,
} from "@/lib/directories";

export const metadata: Metadata = {
  title: "Veterinarians in Pakistan",
  description:
    "Find VetConnect-listed veterinarians in Pakistan by city, specialization, sector and veterinary service.",
  alternates: {
    canonical: "/vets",
  },
};

export const dynamic = "force-dynamic";

/* -------------------------------------------------------
   LOAD PUBLIC VETERINARIANS
------------------------------------------------------- */

async function loadVeterinarians(): Promise<PublicVeterinarian[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const supabase = await createClient();

  const select =
    "user_id, full_name, qualifications, specialization, veterinary_sector, years_experience, city, province, district, tehsil, services, profile_verified, pvmc_verified, image_url, address, google_maps_url, public_phone, contact_email";

  const [account, managed] = await Promise.all([
    supabase
      .from("public_veterinarians")
      .select(select)
      .order("full_name"),

    supabase
      .from("public_managed_veterinarians")
      .select(select)
      .order("full_name"),
  ]);

  const rows=[...(account.data ?? []),...(managed.data ?? [])] as PublicVeterinarian[];
  return [...new Map(rows.filter(row=>row.profile_verified && !row.is_sample).map(row=>[row.user_id,row])).values()];
}

/* -------------------------------------------------------
   VETERINARIAN DIRECTORY
------------------------------------------------------- */

export default async function VeterinarianDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    city?: string;
    service?: string;
    sector?: string;
    consultation?: string;
    near?: string;
  }>;
}) {
  const params = await searchParams;
  const db = isSupabaseConfigured() ? await createClient() : null;
  const [publicVeterinarians, catalogueResult] = await Promise.all([
    loadVeterinarians(),
    db ? db.from("public_vet_practice_service_items").select("veterinarian_user_id,service_name").limit(2000) : { data: [] },
  ]);
  const serviceNames = new Map<string, Set<string>>();
  for (const entry of catalogueResult.data ?? []) {
    const names = serviceNames.get(entry.veterinarian_user_id) ?? new Set<string>();
    names.add(entry.service_name);
    serviceNames.set(entry.veterinarian_user_id, names);
  }
  const veterinarians = publicVeterinarians.map(vet => ({
    ...vet,
    services: [...new Set([...vet.services, ...(serviceNames.get(vet.user_id) ?? [])])],
  }));
  const identity = params.near === "1" ? await getCurrentIdentity() : null;
  const area = identity?.profile;
  const { data: origin } = db && identity ? await db.from("customer_locations").select("latitude,longitude")
    .eq("user_id", identity.userId).maybeSingle() : { data: null };
  const consultations=await publicConsultations(veterinarians.map(v=>v.user_id));

  const query = (params.q ?? "").trim().toLowerCase();
  const city = (params.city ?? "").trim().toLowerCase();
  const service = (params.service ?? "").trim().toLowerCase();
  const sector = (params.sector ?? "").trim().toLowerCase();

  /* -------------------------------------------------------
     PROGRESSIVE FILTERING

     No filter = all approved veterinarians
     One filter = match that filter
     Two filters = both must match
     Three filters = all must match
  ------------------------------------------------------- */

  const visible = veterinarians.filter((vet) => {
    const searchableText = [
      vet.full_name,
      vet.qualifications ?? "",
      vet.specialization ?? "",
      vet.veterinary_sector ?? "",
      vet.city ?? "",
      ...vet.services,
    ]
      .join(" ")
      .toLowerCase();

    const queryMatch =
      !query || searchableText.includes(query);

    const cityMatch =
      !city ||
      city === "all cities" ||
      matchesCity(vet.city,city);

    const sectorMatch =
      !sector ||
      sector === "all sectors" ||
      vet.veterinary_sector?.toLowerCase() === sector;

    const serviceMatch =
      !service ||
      service === "all services" ||
      vet.services.some((item) =>
        item.toLowerCase().includes(service),
      );

    return (
      queryMatch &&
      cityMatch &&
      sectorMatch &&
      serviceMatch && (!params.consultation || (params.consultation === "enabled" ? consultations.has(vet.user_id) : params.consultation === "available" && consultations.get(vet.user_id)?.status === "available"))
    );
  });

  /* -------------------------------------------------------
     FILTER OPTIONS
  ------------------------------------------------------- */

  const nearby = Boolean(area && (area.city || area.province || area.district || origin) && (!city || city === "all cities"));
  const groups = nearby && area ? groupNearbyVets(visible, area, origin) : [visible.map(vet => ({ vet, distance: null }))];
  const groupTitles = ["Within 25 km or your local area", `More in ${area?.province || "your region"}`, "Other areas"];

  const cities = uniqueCities(veterinarians.map((vet) => vet.city));

  const services = [
    ...new Set(
      veterinarians.flatMap((vet) => vet.services),
    ),
  ].sort((a, b) => a.localeCompare(b));

  /*
   * Main veterinary sectors stay visible even when
   * no current veterinarian exists in a particular sector.
   */
  const sectors = [...new Set([
    "Pets", "Livestock", "Poultry", "Dairy", "Fisheries", "Equine",
    ...veterinarians.map(vet => vet.veterinary_sector).filter((sector): sector is string => Boolean(sector)),
  ])].sort((a, b) => a.localeCompare(b));

  const showingSamples = veterinarians.some(
    (vet) => vet.is_sample,
  );

  return (
    <main>
      <SiteHeader />

      {/* ---------------------------------------------------
          PAGE INTRO
      --------------------------------------------------- */}

      <section className="page-hero">
        <div className="shell">
          <span className="section-kicker">
            VERIFIED VETERINARIAN DIRECTORY
          </span>

          <h1>Find the right veterinarian.</h1>

          <p>
            Search veterinarians by animal sector, location,
            specialization and available veterinary services.
            Public listings require VetConnect profile approval
            and PVMC credential review.
          </p>
        </div>
      </section>

      {/* ---------------------------------------------------
          DIRECTORY + FILTERS
      --------------------------------------------------- */}

      <section className="section compact-section">
        <div className="shell">

          <div className="directory-top">
            <div>
              <b>
                {visible.length} veterinarian{" "}
                {visible.length === 1
                  ? "profile"
                  : "profiles"}
              </b>

              <span>
                {showingSamples
                  ? "Demo mode because the backend is not configured"
                  : "Live verified directory"}
              </span>
            </div>

            <form
              className="market-search"
              method="get"
            >
              {params.near === "1" && <input type="hidden" name="near" value="1" />}
              <select name="consultation" aria-label="Online consultation" defaultValue={params.consultation??""}><option value="">All veterinarians</option><option value="enabled">Consultation enabled</option><option value="available">Online &amp; available</option></select>
              {/* NAME / EXPERTISE SEARCH */}

              <input
                name="q"
                defaultValue={params.q ?? ""}
                placeholder="Name, qualification or expertise"
                aria-label="Search veterinarian"
              />

              {/* SECTOR */}

              <select
                name="sector"
                defaultValue={
                  params.sector ?? "All sectors"
                }
                aria-label="Veterinary sector"
              >
                <option value="All sectors">
                  All sectors
                </option>

                {sectors.map((item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ))}
              </select>

              {/* CITY */}

              <select
                name="city"
                defaultValue={
                  params.city ?? "All cities"
                }
                aria-label="City"
              >
                <option value="All cities">
                  All cities
                </option>

                {cities.map((item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ))}
              </select>

              {/* SERVICE */}

              <select
                name="service"
                defaultValue={
                  params.service ?? "All services"
                }
                aria-label="Veterinary service"
              >
                <option value="All services">
                  All services
                </option>

                {services.map((item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ))}
              </select>

              <button
                className="button button-primary"
                type="submit"
              >
                Search
              </button>
            </form>
          </div>

          {/* -------------------------------------------------
              EMPTY RESULT
          ------------------------------------------------- */}

          {params.near === "1" && (!city || city === "all cities") && <p>
            {nearby ? (origin ? "Distances are straight-line estimates from published map pins. Local profiles without a pin are matched by city or district." : "Results are ranked using your saved city, district and region. Save a map pin to compare distances where available.") : "Add your city in account settings to prioritize local veterinarians."}
          </p>}
          {visible.length === 0 ? (
            <div className="empty-state">
              <h2>
                No verified veterinarian matches these filters.
              </h2>

              <p>
                Try removing one or more filters or search
                another city or veterinary sector.
              </p>

              <Link href="/vets">
                Clear search
              </Link>
            </div>
          ) : (
            /* -----------------------------------------------
               VETERINARIAN CARDS
            ----------------------------------------------- */

            groups.map((group, index) => group.length > 0 && <section key={index} className="nearby-vet-group">
              {nearby && <h2>{groupTitles[index]}</h2>}
              <div className="company-grid vc-people-grid">
              {group.map(({ vet, distance }) => (
                <article key={vet.user_id}>
                  <div className={styles.cardIdentity}>
                    <Link href={"/vets/" + vet.user_id} aria-label={"View profile for " + vet.full_name} className={"company-mark profile-photo-frame " + styles.cardPhoto}>
                      <ProfilePhoto imageUrl={vet.image_url} name={vet.full_name} fallback={initials(vet.full_name)} />
                    </Link>
                    <div>
                      <h3><Link href={"/vets/" + vet.user_id}>{vet.full_name}</Link><VetVerificationBadges credentialVerified={vet.pvmc_verified}
                        profileVerified={vet.profile_verified} sample={vet.is_sample} /></h3>
                      <p>{vet.veterinary_sector || "Veterinarian"}{vet.city && <> · <Link className={styles.cityLink}
                        href={"/vets?" + new URLSearchParams({ city: vet.city })}>{vet.city}</Link></>}
                        {vet.province && vet.province !== vet.city && <> · {vet.province}</>}</p>
                    </div>
                  </div>
                  {distance !== null && <p>{distance < 1 ? "Less than 1 km away" : `About ${Math.round(distance)} km away`}</p>}
                  {(vet.public_phone || vet.contact_email || vet.google_maps_url) && <PublicContactLinks phone={vet.public_phone} email={vet.contact_email} mapUrl={vet.google_maps_url} />}
                  {vet.specialization && <p className="profile-specialization">{vet.specialization}</p>}
                  <div className="profile-chips">
                    {vet.qualifications && <span>{vet.qualifications}</span>}
                    {vet.years_experience > 0 && <span>{vet.years_experience} {vet.years_experience === 1 ? "year" : "years"}</span>}
                  </div>
                  {vet.services.length > 0 && <div className={styles.serviceLinks} aria-label="Listed services">
                    {vet.services.slice(0, 2).map((service, index) => (
                      <Link key={service + index} href={"/vets?" + new URLSearchParams({ service })}>{service}</Link>
                    ))}
                    {vet.services.length > 2 && <Link href={"/vets/" + vet.user_id + "#vet-services"}>More services</Link>}
                  </div>}
                  <Link className="button button-primary button-full" href={"/vets/" + vet.user_id}>
                    View veterinarian profile
                  </Link>
                </article>
              ))}
              </div>
            </section>)
          )}
        </div>
      </section>

      {/* ---------------------------------------------------
          TRUST MODEL
      --------------------------------------------------- */}

      <section className="section section-soft">
        <div className="shell two-col">

          <div>
            <span className="section-kicker">
              TRUST MODEL
            </span>

            <h2>
              Two checks, two clear badges.
            </h2>

            <p>
              PVMC credential verification and VetConnect
              profile verification remain separate.
              Registration numbers and supporting evidence
              remain private.
            </p>
          </div>

          <div className="spec-list">

            <div>
              <b>PVMC Verified</b>

              <span>
                Veterinary credential matched with an
                accepted official source or supporting
                evidence.
              </span>
            </div>

            <div>
              <b>VetConnect Verified Profile</b>

              <span>
                Identity and public professional profile
                reviewed by VetConnect.
              </span>
            </div>

            <div>
              <b>Structured Filters</b>

              <span>
                Veterinarians can be discovered by sector,
                specialization, services and location.
              </span>
            </div>

          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

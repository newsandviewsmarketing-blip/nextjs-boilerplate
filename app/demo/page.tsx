import Link from "next/link";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import { demoProfessionals } from "./review-fixtures";
import { demoClinics, demoClinicIsOnline } from "../clinics/demo-clinic";
import styles from "./demo.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "VetConnect demonstration profiles", robots: { index: false, follow: false } };

export default function DemoPage() {
  return <main>
    <SiteHeader />
    <section className="page-hero"><div className="shell">
      <h1>VetConnect demonstration profiles</h1>
      <p>Compare online consultations and on-site clinics. See how teams, fees and opening hours are displayed, then try a sample appointment slot. All profiles and appointments on this page are demonstrations.</p>
    </div></section>
    <section className="section compact-section"><div className={"shell " + styles.grid}>
      {demoProfessionals.map(entry => <article key={entry.key} className={styles.card}>
        <span className={styles.badge}>Demo profile</span>
        <h2>{entry.name}</h2><p className={styles.meta}>{entry.type} · {entry.city}</p>
        <p>{entry.summary}</p>
        <Link className="button button-primary" href={"/professionals/" + entry.profile.slug}>View profile</Link>
      </article>)}
    </div></section>
    <section id="demo-clinics" className="section section-soft">
      <div className="shell">
        <h2>Demo clinics</h2>
        {[true, false].map(online => <section key={String(online)} className="section compact-section">
          <h3>{online ? "Online consultation" : "On-site clinics"}</h3>
          <div className={styles.grid}>
            {demoClinics.filter(clinic => demoClinicIsOnline(clinic) === online).map(clinic => (
              <article key={clinic.slug} className={styles.card}>
                <span className={styles.badge}>Demo clinic</span>
                <h4>{clinic.clinic_name}</h4>
                <p className={styles.meta}>{clinic.city} · {online ? "Online" : "On-site"}</p>
                <p>{clinic.description}</p>
                <Link className="button button-primary" href={"/clinics/" + clinic.slug}>View demo clinic</Link>
              </article>
            ))}
          </div>
        </section>)}
      </div>
    </section>
    <SiteFooter />
  </main>;
}

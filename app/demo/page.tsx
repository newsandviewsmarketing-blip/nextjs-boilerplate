import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import { demoClinicReview, demoProfessionals, isDemoPreview } from "./review-fixtures";
import styles from "./demo.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "VetConnect demonstration profiles", robots: { index: false, follow: false } };

export default function DemoPage() {
  if (!isDemoPreview()) notFound();
  return <main>
    <SiteHeader />
    <section className="page-hero"><div className="shell">
      <h1>VetConnect demonstration profiles</h1>
      <p>Four fictional professionals and one clinic. Open any profile to see how its public information is presented.</p>
    </div></section>
    <section className="section compact-section"><div className={"shell " + styles.grid}>
      {demoProfessionals.map(entry => <article key={entry.key} className={styles.card}>
        <span className={styles.badge}>Demo profile</span>
        <h2>{entry.name}</h2><p className={styles.meta}>{entry.type} · {entry.city}</p>
        <p>{entry.summary}</p>
        <Link className="button button-primary" href={"/professionals/" + entry.profile.slug}>View profile</Link>
      </article>)}
      <article className={styles.card}>
        <span className={styles.badge}>Demo clinic</span>
        <h2>{demoClinicReview.name}</h2><p className={styles.meta}>{demoClinicReview.city}</p>
        <p>See the care team, service fees, clinic hours and an interactive booking example.</p>
        <Link className="button button-primary" href={demoClinicReview.href}>View clinic</Link>
      </article>
    </div></section>
    <SiteFooter />
  </main>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/admin";
import AdminNav from "../components/AdminNav";
import { demoClinicReview, demoProfessionals, isDemoPreview } from "../../demo/review-fixtures";
import styles from "../../demo/demo.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Demo applications review", robots: { index: false, follow: false } };

export default async function DemoReviewsPage() {
  if (!isDemoPreview()) notFound();
  const identity = await requireAdminPermission("admin.view", "/admin/demo-reviews");
  const records = [
    ...demoProfessionals.map(entry => ({ ...entry, href: "/professionals/" + entry.profile.slug })),
    demoClinicReview,
  ];
  return <main className="vc-admin-page"><section className="section compact-section">
    <div className="shell admin-control-layout">
      <div className="admin-control-sidebar"><AdminNav roles={identity.roles} /></div>
      <div className="admin-control-content vc-admin-main">
        <header className="vc-admin-toolbar"><div>
          <h1>Demo applications review</h1>
          <p>Five fictional applications show the review checklist and example decisions.</p>
        </div><Link className="button button-secondary" href="/admin">Admin overview</Link></header>
        <section className={styles.adminStack} aria-label="Demo applications">
          {records.map((record, index) => <details key={record.key} open={index === 0}>
            <summary>{record.name} · {record.city} · <span className={styles.badge}>{record.status}</span></summary>
            <p>{record.type} · Reference DEMO-{String(index + 1).padStart(3, "0")}</p>
            <h2>Example evidence checklist</h2>
            <ul>{record.documents.map((document, documentIndex) => <li key={document}>
              {document} · {record.status === "Approved" ? "Reviewed in example"
                : record.status === "Needs correction" && documentIndex === record.documents.length - 1 ? "Correction requested" : "Awaiting review"}
            </li>)}</ul>
            <p><strong>Example decision:</strong> {record.status === "Approved" ? "Profile review accepted for this example."
              : record.status === "Needs correction" ? "A clearer work reference is required." : "Waiting for the initial review."}</p>
            <Link href={record.href}>Open demonstration profile</Link>
          </details>)}
        </section>
      </div>
    </div>
  </section></main>;
}

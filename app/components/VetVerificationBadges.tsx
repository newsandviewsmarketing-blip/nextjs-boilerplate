import styles from "./verification-checks.module.css";

export default function VetVerificationBadges({
  credentialVerified,
  profileVerified,
  sample,
}: {
  credentialVerified?: boolean | null;
  profileVerified?: boolean | null;
  sample?: boolean | null;
}) {
  if (sample) return <span className="sample-label">Sample profile</span>;
  if (!credentialVerified && !profileVerified) return null;

  return (
    <span className={styles.checks}>
      {profileVerified && <span className={styles.platform} role="img"
        aria-label="VetConnect profile verified" title="VetConnect profile verified"><span className={styles.check} aria-hidden="true" />VetConnect</span>}
      {credentialVerified && <span className={styles.credential} role="img"
        aria-label="PVMC credential verified" title="PVMC credential verified"><span className={styles.check} aria-hidden="true" />PVMC</span>}
    </span>
  );
}

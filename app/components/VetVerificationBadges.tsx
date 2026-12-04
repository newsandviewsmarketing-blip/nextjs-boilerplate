export default function VetVerificationBadges({
  credentialVerified,
  profileVerified,
  sample,
}: {
  credentialVerified?: boolean | null;
  profileVerified?: boolean | null;
  sample?: boolean | null;
}) {
  if (sample) return <span className="vc-trust">Sample profile</span>;
  if (!credentialVerified && !profileVerified) return null;
  return (
    <div aria-label="Verification">
      {credentialVerified && <span className="vc-trust vc-trust-pvmc">✓ PVMC Verified</span>}
      {profileVerified && <span className="vc-trust vc-trust-platform">✓ VetConnect Verified</span>}
    </div>
  );
}

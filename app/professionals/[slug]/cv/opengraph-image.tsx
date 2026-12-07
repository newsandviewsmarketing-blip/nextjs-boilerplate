import { ImageResponse } from "next/og";
import { loadProfessional } from "../public-profile";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "VetConnect professional CV";
export const dynamic = "force-dynamic";

export default async function CvSocialImage({ params }: { params: Promise<{ slug: string }> }) {
  const data = await loadProfessional((await params).slug);
  if (!data || data.nonClinicalException) return new Response(null, { status: 404 });

  const { profile } = data;
  const name = profile.full_name.trim().slice(0, 100);
  const role = (profile.headline || profile.professional_type || "").trim().slice(0, 135);
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", backgroundColor: "#142545", color: "#fff", padding: 64, borderTop: "14px solid #c7a354" }}>
      <div style={{ display: "flex", color: "#efcc80", fontSize: 30, fontWeight: 700 }}>VetConnect Pakistan</div>
      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: name.length > 55 ? 55 : 74, fontWeight: 700, lineHeight: 1.1, overflowWrap: "anywhere" }}>{name}</div>
        {role && <div style={{ display: "flex", color: "#d3dced", fontSize: 34, marginTop: 22, overflowWrap: "anywhere" }}>{role}</div>}
      </div>
      <div style={{ display: "flex", color: "#efcc80", fontSize: 26 }}>{profile.is_sample ? "Sample professional CV" : "Professional CV"}</div>
    </div>,
    size,
  );
}

type QueryError = { code?: string; message?: string };
type QueryResult = { error: QueryError | null };

export const clinicPublicFields = "id, slug, clinic_name, facility_type, description, city, province, district, tehsil, logo_url, cover_image_url, address, public_phone, public_email, website, working_hours, emergency_service, services, species, profile_verified";
export const clinicPublicFieldsWithServiceCities = `${clinicPublicFields}, other_cities`;

export async function loadCompatibleClinicQuery<T extends QueryResult>(
  query: (fields: string) => PromiseLike<T>,
): Promise<T> {
  const result = await query(clinicPublicFieldsWithServiceCities);
  if (result.error?.code === "42703" && /\bother_cities\b/i.test(result.error.message ?? "")) {
    return query(clinicPublicFields);
  }
  return result;
}

export function isApprovedPublicClinic(
  clinic: { profile_verified?: boolean | null; is_sample?: boolean | null } | null,
) {
  return clinic?.profile_verified === true && !clinic.is_sample;
}

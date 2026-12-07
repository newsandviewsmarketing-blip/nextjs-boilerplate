import { canonicalCity, matchesCity } from "./city-normalization";

type Point = { latitude: number; longitude: number };
type Area = { city?: string | null; province?: string | null; district?: string | null };
type VetArea = Area & { google_maps_url?: string | null };

export function publicMapPoint(value?: string | null): Point | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["www.google.com", "google.com", "maps.google.com"].includes(url.hostname)) return null;
    const query = url.searchParams.get("query") ?? url.searchParams.get("q") ?? "";
    const coordinates = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(query);
    if (!coordinates) return null;
    const latitude = Number(coordinates[1]);
    const longitude = Number(coordinates[2]);
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    return { latitude, longitude };
  } catch {
    return null;
  }
}

function distanceKm(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) *
    Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

function regionName(value?: string | null) {
  const region = (value ?? "").trim().toLowerCase().replace(/[^a-z]/g, "");
  return ["ajk", "azadkashmir", "azadjammukashmir", "azadjammuandkashmir"].includes(region) ? "azadkashmir" : region;
}

export function groupNearbyVets<T extends VetArea>(vets: T[], area: Area, origin?: Point | null) {
  const groups: { vet: T; distance: number | null }[][] = [[], [], []];
  const region = regionName(area.province);
  for (const vet of vets) {
    const point = publicMapPoint(vet.google_maps_url);
    const distance = origin && point ? distanceKm(origin, point) : null;
    const sameRegion = Boolean(region && region === regionName(vet.province));
    const compatibleRegion = !region || !regionName(vet.province) || sameRegion;
    const sameArea = compatibleRegion && (
      Boolean(canonicalCity(area.city)) && matchesCity(vet.city, area.city) ||
      Boolean(canonicalCity(area.district)) && matchesCity(vet.district, area.district)
    );
    const tier = (distance !== null ? distance <= 25 : sameArea) ? 0 : sameRegion ? 1 : 2;
    groups[tier].push({ vet, distance });
  }
  for (const group of groups) group.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  return groups;
}

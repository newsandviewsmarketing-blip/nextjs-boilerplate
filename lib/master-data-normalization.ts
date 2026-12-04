export function normalizeReferenceLabel(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function referenceMatches(
  item: { label: string; code?: string | null; metadata?: Record<string, unknown> | null },
  query: string,
): boolean {
  const needle = normalizeReferenceLabel(query);
  if (!needle) return true;
  const aliases = Array.isArray(item.metadata?.approved_aliases)
    ? item.metadata.approved_aliases.filter((value): value is string => typeof value === "string")
    : [];
  return [item.label, item.code ?? "", ...aliases].some((value) => normalizeReferenceLabel(value).includes(needle));
}

export function csvReferenceCell(value: unknown): string {
  const raw = String(value ?? "");
  const probe = raw.trimStart();
  const safe = /^[=+@-]/.test(probe) || raw.startsWith("\t") || raw.startsWith("\r") || raw.startsWith("\n") ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}

/** Search-only names from an already authorized/public company record. */
export type CompanyDirectoryNames = {
  company_name: string;
  legal_name?: string | null;
  trade_name?: string | null;
};

function companyNameTokens(value: string) {
  return value.normalize("NFKD").toLowerCase()
    .replace(/\p{M}+/gu, "")
    .replaceAll("&", " and ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** A transliteration is a search hint, never an identity, group or membership key. */
function searchToken(token: string) {
  return ["jadeed", "jadid", "جدید", "جديد"].includes(token) ? "jadeed" : token;
}

export function matchesCompanyDirectoryName(record: CompanyDirectoryNames, query: string): boolean {
  const tokens = companyNameTokens(query).map(searchToken);
  if (!tokens.length) return false;
  return [record.company_name, record.legal_name, record.trade_name].some((value) => {
    if (!value) return false;
    const names = companyNameTokens(value).map(searchToken);
    return tokens.every((word) => names.some((name) => name.startsWith(word)));
  });
}

export function extraCompanyDirectoryNames(record: CompanyDirectoryNames): {
  legalName?: string;
  tradeName?: string;
} {
  // Preserve official spelling on screen. Ignore only formatting duplicates.
  const formatKey = (name: string) => companyNameTokens(name).join(" ");
  const canonical = formatKey(record.company_name);
  const legalName = record.legal_name?.trim();
  const tradeName = record.trade_name?.trim();
  return {
    legalName: legalName && formatKey(legalName) !== canonical ? legalName : undefined,
    tradeName: tradeName && formatKey(tradeName) !== canonical &&
      (!legalName || formatKey(tradeName) !== formatKey(legalName)) ? tradeName : undefined,
  };
}

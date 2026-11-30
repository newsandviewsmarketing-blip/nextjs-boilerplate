/** Fail closed: profile completeness and self-declared expertise are not approval. */
export function clinicalCredentialEligible(input: { roles: readonly string[]; accountStatus?: string|null; profileStatus?: string|null; credentialStatus?: string|null; registrationNumber?: string|null; documentedDegree: boolean }): boolean {
 return input.roles.includes('veterinarian') && input.accountStatus==='active' && input.profileStatus==='approved' && input.credentialStatus==='approved' && Boolean(input.registrationNumber?.trim()) && input.documentedDegree;
}
export const CLINICAL_SPECIES = {
 'Pets / Companion Animals':['Dog','Cat','Rabbit','Pet birds'],
 'Poultry':['Broiler','Layer','Breeder','Turkey','Duck','Quail'],
 'Dairy / Cattle':['Cattle','Buffalo'],
 'Livestock / Small Ruminants':['Sheep','Goat','Cattle','Buffalo','Camel'],
 'Equine':['Horse','Donkey','Mule'],
 'Aquaculture / Fisheries':['Fish','Shrimp'],
 'Wildlife / Zoo':['Wildlife / zoo animal'],
} as const;
/** Only explicitly reviewed areas are accepted; never infer approval from profile text. */
export function speciesForReviewedAreas(areas: readonly string[]): string[] {
 return [...new Set(areas.flatMap(area=>Object.hasOwn(CLINICAL_SPECIES,area)?[...CLINICAL_SPECIES[area as keyof typeof CLINICAL_SPECIES]]:[]))];
}

/** Category membership is discovery only, never a clinical permission. */
export function approvedSpecies(grants: readonly {species:string; status:string}[]): string[] {
 const known = new Set<string>(Object.values(CLINICAL_SPECIES).flat());
 return [...new Set(grants.filter(g=>g.status==='approved' && known.has(g.species)).map(g=>g.species))];
}

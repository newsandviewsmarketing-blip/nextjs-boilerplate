# VC-020: VetConnect Central Master Profile

VetConnect Pakistan shall maintain a single, continuously expandable Master Data Profile for all shared reference data and registered entity identities.

The Master Profile shall include companies, manufacturers, brands, products, generic names, ingredients, institutions, universities, degrees, courses, skills, specializations, countries, cities, sectors, categories, subcategories and uncategorized records.

Every master record shall have a permanent unique ID, standard name, applicable legal name, display name, alternative names, category, context, verification status and administrative history.

New registrations and submissions shall be checked against existing master records. Potential duplicates and alternative spellings shall be presented for manual administrative review.

Similar names shall not automatically be considered identical. Context, legal identity, registration details, classification and business relationships shall determine whether records remain separate or are linked.

Administrators shall be able to manually add, edit, classify, reclassify, link, merge or deactivate records when appropriate.

Approved master name changes shall be reflected across linked modules without altering legally significant historical records.

The system shall remain expandable, allowing new categories, subcategories, terminology and unique records to be added whenever required.

No automatic merging, unrestricted replacement or destructive deletion shall be permitted.

The existing Master Data architecture shall be retained and extended rather than creating competing databases.

## Implementation acceptance
- Inventory existing master_data_items and master_data_suggestions and module dependencies before schema changes.
- Keep entity ownership and access verification separate from name matching.
- Provide manual admin review, stable references, aliases, audit history and safe category changes.
- Verify existing records, permissions, staging migrations and regression tests before production release.
- Status: approved specification; implementation and acceptance pending.

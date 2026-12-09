# VC-020 extension: Company Profile Editor and VNV Vets Guide reference architecture

Status: proposed implementation specification, not a completed feature or production migration.

## Scope
Primary company registration captures essential identity and verification evidence only. A post-registration Company Profile Studio manages identity, business activities, sectors, brands, portfolio and services. The VNV Vets Guide Pakistan is an editorial reference/index, not a purchasing or treatment system. Marketplace publication is separate, with appropriate legal and access restrictions; no reference publication confers permission to sell, prescribe or supply a regulated product.

## Existing architecture inventory (read-only production inspection)
- companies / company_profiles / company_profile_content: canonical company ID, legacy linkage and profile presentation/classification.
- products: existing product identity, category, subclass, technical descriptions, species and status; includes company_id and legacy company_user_id.
- product_variants: product presentations, SKU, barcode and pack details.
- generic_substances / product_ingredients: normalized ingredient and formula references.
- product_company_relationships: manufacturer, importer, marketer, distributor and other relationships, subject to separate review.
- product_regulatory / product_compliance / product_evidence / product_evidence_claims: evidence, claims and verification; private evidence must stay private.
- product_media: reviewed media and public visibility.
- master_data_items / master_data_suggestions: extensible category hierarchy and manual review.
- service_catalog and veterinary practice service tables: existing clinical service scope; do not conflate general company services with clinical authorization.
- /learn is currently a learning hub, not a complete product reference guide.

## Editor navigation
Identity and public contact; Business activities and sectors; Brands and portfolio overview; Product catalogue management; Services; Introduction and media; Private management; Review and publication. Avoid one long form. Independent save per module, preserve unsaved inputs on validation or network errors, server-owned recovery drafts with RLS, mobile and desktop responsive layout. Preserve initial registration evidence, old business descriptions and approved records. Avoid automatic changes to public email or ownership.

## Proposed classification (editorial, not regulatory determination)
Independent axes: business activity (manufacturer, brand owner, importer, distributor, marketer, service provider, etc.); sector/species; product or service; product family and subcategory; technical attributes; jurisdiction-specific regulatory applicability and verified evidence.
- Veterinary pharmaceuticals (including antibacterial medicines as a distinct subclass); veterinary biologicals (vaccines and other immunological preparations); feed and nutrition (complete feed, feed materials, premixes, feed additives, nutritional supplements and nutraceuticals); diagnostics; biosecurity and hygiene; equipment and technology; genetics; pet care; agriculture and food-chain products. Distinct category labels may coexist via reviewed cross-references. Biological origin alone is not a sufficient basis to classify antibiotics or nutritional products as veterinary biologics.
- Proposed service families: equipment installation and maintenance, laboratory services, training, feed consultancy, farm management and other professional services. Clinical service authorizations remain in the existing verified practice module.
- Technical field sets vary by category: nutritional label and composition for feed; technical model, capacity, dimensions, warranty for equipment; reference-only reviewed label/evidence fields for animal-health products; capability and coverage for services.
- Store canonical IDs and reviewed aliases; preserve legacy category labels until manually reconciled. Do not automatically merge entities or claim regulatory status from category.

## Vets Guide outputs
Company, Product, Generic/Formula indexes; species and purpose index where evidence exists; consistent reference IDs, last-reviewed date, print export and stable QR links. Read-only approved public projection, independent from marketplace availability, no procurement or treatment instructions. Regulatory reference available is not equivalent to regulatory approval. Separate company, product and claim verification badges. Do not copy private evidence or management contact information into the public guide.

## Release sequence and acceptance
1. Inventory actual UI, routes, permissions, existing category references, normalized records and legacy mappings.
2. Define shared stable taxonomy and manual crosswalk; verify staging data before migration. Add service-offer model only after inventory establishes a gap.
3. Implement category-aware editor with safe per-module save and server validation; share component across authorized company and admin editors.
4. Link normalized product and company records without duplicate identity; maintain versioned review and audit history.
5. Implement read-only guide indexes and print/QR from reviewed public data; keep separate from marketplace transaction workflow.
6. Test legacy migration, RLS, permission isolation, no private data disclosure, mobile/laptop, failed submission recovery, and publication review. Keep production unchanged until final checks pass.

References for editorial distinction: DRAP veterinary and biological drug classification pages; USDA APHIS veterinary biologics overview. Pakistan-specific regulatory applicability requires evidence and review for each record.

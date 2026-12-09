# VetConnect Enterprise — direct GitHub integration candidate

9 December 2026. PR #217, based on current main (52a9a084b7e60f5fec046dd449ca5193e118a057). NOT a certified production release.

1. Review docs/master/VC-MASTER-013-A.md and docs/master/DIRECT-INTEGRATION-RELEASE.md. This branch contains the functional source, test, template and migration changes from the previously supplied verification-email consolidated candidate. No ZIP overwrite or force push is required.
2. Use Node 22, npm ci, npm run audit, npm test, npm run lint, npm run typecheck, npm run build, npm run security:audit and npm run release:gate. The exact PR head must pass. Historical local test results do not prove this build.
3. Run supabase/preflight/20261209_full_workspace_preflight.sql and 20261209_enterprise_preflight.sql in both environments. Reconcile actual schema and migration history; never blindly replay migrations or reset production. Review backups and restoration first. Install missing migrations only after staging approval, and pause/drain notification workers before queue migration.
4. Preserve the existing working Supabase Auth and SMTP configuration. The three template files are review candidates, not installed hosted templates. See the direct-integration release notes for separate controlled email verification steps.
5. Perform authenticated staging/browser tests, mobile visual QA, role and company isolation, clinical authority and appointment slot validation. Deploy only the exact accepted commit with compatible migrations and recovery approval.
6. RELEASE-MANIFEST.json is a historical generated archive artifact until regenerated from the exact accepted tree using npm run release:manifest. Never resolve generated manifest conflicts by combining old hashes.

The previous archive retains the original Word/Excel master plan and historical logs; those binary and historical attachments are not necessary runtime dependencies.

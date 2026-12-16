# Implementation Notes

- **Existing App Preservation**: All 17 existing tables in `supabase/migrations/0001_schema.sql` are preserved with their exact PascalCase quoted column names so `lib/db.js`, `lib/engine.js`, and existing Next.js pages continue working without breaking changes.
- **Next Phases**: Phase 3–8 will extend `lib/consts.js`, `lib/db.js`, `lib/engine.js`, and Supabase migrations (`0005+`) to wire up progressive preferences, group travel, catalog-based budget thresholds, inter-city transport, trip monitoring, and automatic feedback processing—while preserving the approved frontend design baseline (Principles 21–25).

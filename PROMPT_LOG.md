# Prompt Log

## Initial PAMASAHE implementation request

- **Prompt:** Build the approved PAMASAHE MVP using the 12-step workflow, with React/Vite, Express, Supabase, anonymous trip access, grounded AI explanations, protected administration, tests, documentation, and Vercel deployment. Do not present estimate/payment differences as proof of overcharging.
- **Result:** Implemented the passenger and administrator workflows, Express API, Supabase migration, anonymous token isolation, verified-fare calculations, routing and grounded AI integrations, required documentation, and Vercel configuration. The migration keeps exactly three application tables, enables RLS without public table policies, rejects overlapping verified fare periods, and preserves fare-rule history. `.env.example` contains variable names with blank values only.
- **Verification:** Typecheck passed; 18 server test files (56 tests) and the client test (2 tests) passed; server/client production builds passed; `npm audit` found 0 vulnerabilities. An isolated PGlite run applied the migration and verified the three-table schema, RLS/no public policies, overlap rejection, preserved revisions, and anonymous write denial. The built client homepage and calculator were smoke-tested in a browser.
- **Limitations:** No provider credentials are configured, so live Supabase, OpenRouteService, OpenAI, Upstash, and deployment behavior have not been verified. Production deployment and the `v0.2.0` release tag remain pending those credentials and deployment checks.

## Approved actual-fare workflow implementation

- **Prompt:** Add Option A actual-fare support so passengers save an estimated trip first, retrieve it anonymously, enter or correct the actual fare, and receive a neutral comparison.
- **Result:** Added the owner-only `PATCH /api/trips/:id` workflow, actual-fare precision validation, dual ID/SHA-256 hash update filtering, service-role column-level database permission migration, frontend entry/correction controls, focused tests, and API documentation.
- **Verification:** Server typecheck passed; client typecheck passed. Before the final cross-session test correction, the server suite passed 66 tests. The final server suite passed 70 tests across 18 test files, and the client suite passed 3 tests across 1 test file. Both production builds passed. The separate migration was reviewed without execution, and no production database or deployment actions were performed.

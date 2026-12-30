# Approved Development Plan

## Goal

Deliver an incremental, privacy-conscious transportation fare information system for passengers in Ipil, Zamboanga Sibugay. Search and calculations use verified fare information only; estimates are clearly labeled and never treated as proof of driver overcharging.

## Approved scope and decisions

- Separate project-local Git root in `C:\Users\MARK\Desktop\PAMASAHE`; do not change the parent repository.
- React/Vite frontend, stateless Express API, Supabase PostgreSQL, Vercel deployment.
- Coverage limited to Ipil municipality for the MVP.
- OpenRouteService provides geocoding/road distance; OpenAI provides server-grounded fare explanations.
- Supabase Auth pre-provisioned administrators; the API verifies signed identities and trusted `app_metadata.role` values.
- Upstash Redis shared rate limiting for the Vercel deployment.
- Exactly three PAMASAHE application tables: `transport_types`, `fare_rules`, and `trips`. Add nullable `expiration_date` to fare rules. Save trips only with a verified applicable rule.
- Fare formulas: base fare plus included distance/additional per-kilometer rate, or validated fixed-fare distance tiers (`upToKm`, `fare`, final open-ended tier). No surge or extra charges in MVP; estimates round to two currency decimal places.

## Proposed structure

```text
client/                 React/Vite pages, accessible UI, API client
server/                 Express routes, schemas, services, repositories, tests
api/                    Vercel Express function entry
supabase/migrations/    Versioned schema, constraints, RLS
docs/                   Product, stories, architecture, ERD, examples, plan
.github/                Project-specific Copilot instructions
api.http                Manual endpoint examples, including invalid requests
README.md               Setup, operation, security, and deployment notes
PROMPT_LOG.md           Coding prompts and outcomes
```

## API

- `GET /api/fare-rules`: search active transport types and verified, effective rules.
- `POST /api/fare-rules`, `PATCH /api/fare-rules/:id`: protected administrator operations with source/date validation and historical preservation.
- `POST /api/fare-estimates`: validate Ipil locations and transport type, obtain road distance, select an applicable verified rule, and calculate an estimate or explain that none applies.
- `POST /api/trips`, `GET /api/trips`: issue a cryptographically random anonymous bearer token once, persist only its hash, and authorize retrieval by that hash.
- `PATCH /api/trips/:id`: let the owning anonymous session enter or correct `actual_fare`; update authorization requires both trip ID and the SHA-256 token hash.
- `POST /api/ai/fare-explanation`: fetch trusted fare/trip context server-side and return a constrained explanation distinguishing facts, estimates, and unknowns.

All endpoints validate input, return consistent safe JSON errors, and apply limits. Administrator authorization is never read from browser-supplied role data.

## Schema and relationship

```text
transport_types (1) ──────< fare_rules
       │                         │
       └──────────────< trips >──┘
```

The three tables include primary/foreign keys, required fields, nonnegative fare/distance checks, status/formula constraints, indexes, and RLS without public table policies. Trip records retain a fare-rule snapshot. Historical fare rules are not destructively deleted.

## Milestones

1. Architecture approval.
2. Save approved project documentation.
3. Scaffold client/server.
4. Add project rules, environment template, and `.gitignore`.
5. Add Supabase migrations and private-access policies.
6. Implement fare search/admin, estimates, trips, then AI.
7. Test APIs, including malformed, unauthorized, unavailable-rule, and token-isolation cases.
8. Build responsive UI against mock data.
9. Connect API and AI.
10. Resolve exact errors, review the complete diff, and log prompts/results.
11. Deploy approved configuration to Vercel/Supabase.
12. Verify production and tag `v0.2.0` after acceptance.

## Risks and assumptions

Provider accounts, keys, quotas, and production administrator provisioning are user-owned prerequisites. OpenRouteService location resolution must reject uncertain or out-of-area locations rather than fabricate distances. OpenAI is non-authoritative; unsupported claims must be excluded. Rate limits use a shared store for serverless instances. Token handling must avoid unnecessary client persistence. The parent repository has unrelated pre-existing deletions and must remain untouched.

## Acceptance

Verified-only public fare results with source/effective dates; deterministic estimates from road distance with explicit no-rule responses; validation of invalid rules; one-time anonymous tokens with hash-only storage and isolated retrieval; server-verified administrator authorization; grounded AI explanations without accusations; limits and secret isolation; required documentation/API examples; passing tests/builds; production checks before the release tag.

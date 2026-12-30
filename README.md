# PAMASAHE

Transportation Fare Monitoring and Transparency System for Ipil, Zamboanga Sibugay. The MVP helps passengers search verified fare information, request road-distance-based estimates, save anonymous trip records, and ask for grounded explanations. An estimate is not proof of overcharging.

## Requirements

- Node.js 20 or newer and npm
- Supabase project (or Supabase CLI plus Docker for local development)
- OpenRouteService API key for estimates
- OpenAI API key for fare explanations
- Upstash Redis REST credentials for shared API rate limits

## Setup

1. Copy `.env.example` to `.env` and set server credentials. Never commit `.env`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for administrator sign-in. These are public client values; database access remains behind the API and RLS.
3. Install dependencies with `npm install`.
4. Apply migrations to the selected Supabase project with the Supabase CLI (`supabase db push`) or run the migration files through the approved migration workflow.
5. Start both applications with `npm run dev`. The client runs at `http://localhost:5173`; the API runs at `http://localhost:3000`.

The client contains no passenger registration. Provision administrator users through Supabase Auth and set the trusted `app_metadata.role` to `admin` using a secure administrator-only process. Never set authorization roles from browser-editable user metadata.

## Commands

- `npm run dev` — client and API development servers
- `npm run build` — production client and server builds
- `npm run typecheck` — TypeScript checks for both workspaces
- `npm test` — focused API and client tests

Use `api.http` for example API calls. Requests that create or read trips need a token returned by the trip-creation response.

Trip creation saves the server-calculated estimate with `actual_fare` unset. The passenger can later retrieve that trip and use `PATCH /api/trips/:id` with the anonymous bearer token to enter or correct the actual fare. Updates require both the trip ID and SHA-256 token hash. The estimate-versus-payment difference is informational and is not a finding of overcharging.

## Privacy and safety

- The application has exactly three PAMASAHE data tables: `transport_types`, `fare_rules`, and `trips`.
- Public browser code does not write to Supabase tables. The API uses the service key only on the server; RLS is enabled and no public table policies are provided.
- Locations are sent to OpenRouteService to geocode and calculate road routes; successful estimates display a route with OpenStreetMap tiles.
- Trip tokens are high-entropy random bearer secrets. Only SHA-256 token hashes are persisted.
- Only verified, active, currently effective fare rules are used for official public results.
- AI output is explanatory, never authoritative. It must not invent rates or determine that a driver overcharged.
- Use made-up data in tests. Do not put personal information or secrets in source control.

## Deployment

`vercel.json` configures the Vite static build and the Express API function. Configure server-only environment variables in the deployment platform and public Supabase Auth values as `VITE_` variables. Configure Upstash Redis, OpenRouteService, OpenAI, and Supabase before enabling corresponding features. Validate deployment behavior before tagging `v0.2.0`.

## Project documentation

See [docs/development-plan.md](docs/development-plan.md), [docs/product-brief.md](docs/product-brief.md), [docs/user-stories.md](docs/user-stories.md), [docs/architecture.md](docs/architecture.md), [docs/erd.md](docs/erd.md), [docs/sample-json.md](docs/sample-json.md), and [PROMPT_LOG.md](PROMPT_LOG.md).

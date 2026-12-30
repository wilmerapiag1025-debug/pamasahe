# Architecture

## Components

- **React/Vite client:** responsive public pages, administrator sign-in, and API services. It is an untrusted client and contains no server credentials.
- **Express API:** stateless routes validate requests, enforce authorization and rate limits, call business services, and return safe JSON.
- **Supabase PostgreSQL:** three application tables; RLS enabled without public policies. The API alone uses the server-only service role key.
- **Supabase Auth:** pre-provisioned administrator identities. The API verifies bearer tokens with Supabase Auth and checks trusted `app_metadata.role`.
- **OpenRouteService:** geocoding and road-distance retrieval for locations in Ipil.
- **OpenStreetMap:** attributed tiles and a route polyline shown for a successful estimate; location text is disclosed to the routing provider.
- **OpenAI:** constrained explanation generation using only context fetched by the API.
- **Upstash Redis:** distributed rate limiting suitable for multiple serverless instances.
- **Vercel:** static Vite build plus Express API function.

## Request boundaries

The browser sends user input to the API. The API validates it before calling providers. Fare selection and calculation happen server-side from the database, never from browser-supplied rates. Trip retrieval hashes the bearer token and queries only matching rows. Actual-fare updates hash the supplied bearer token and filter the actual database update by both trip ID and token hash. AI requests are grounded with server-selected rules/trips and cannot change official data.

## Data access

Do not expose a public write policy for application tables. Enable RLS and use the server-only Supabase service role only in repository code. All browser writes, including administrator changes, go through authenticated API routes.

## Failure handling

Provider timeouts, missing credentials, unknown addresses, invalid inputs, unavailable fare rules, and rate-limit responses are explicit. Do not substitute straight-line distance, guessed rates, generic successful results, or fabricated AI facts when a dependency fails.

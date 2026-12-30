# PAMASAHE project instructions

- Keep changes within this project-local repository. Do not touch the parent repository.
- Use exactly three PAMASAHE application tables unless the user approves an exception.
- Never display unverified rates as official or imply an estimate proves driver overcharging.
- Validate all client input on the server. Never trust a browser-supplied administrator role or fare.
- Keep credentials server-side, persist only hashes of anonymous access tokens, and do not commit `.env`.
- Use migrations for schema changes and preserve fare-rule/trip history.
- Add focused tests for behavior and run relevant typechecks/builds/tests before reporting completion.

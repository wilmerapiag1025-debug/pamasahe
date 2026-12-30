# User Stories

## Passenger / visitor

- As a passenger, I can search transport types and verified fare rules so I can see the source and effective date.
- As a passenger, I can enter a pickup and destination and choose transport so I can receive a clearly labeled road-distance-based estimate.
- As a passenger, I receive a clear explanation when no verified applicable fare rule or route is available.
- As a passenger, I can save trip details and an actual payment without creating an account.
- As a passenger, I can retrieve only my own saved trips using a secret access token.
- As a passenger, I can ask the fare assistant to explain a calculation using backend-verified context.
- As a passenger, I am not told that a driver overcharged solely because a payment differs from an estimate.

## Administrator

- As an administrator, I can sign in using a pre-provisioned account and manage transport types and fare rules.
- As an administrator, I must provide an official source and effective date before publishing a fare rule.
- As an administrator, I can verify or reject rules and preserve historical fare information.
- As an administrator, my role is verified by the server, not trusted from browser input.

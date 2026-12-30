# Sample API JSON

Examples use made-up locations, rates, and source references. Replace them only with verified local data.

## Health

`GET /api/health`

```json
{ "data": { "status": "ok" } }
```

## Fare search

`GET /api/fare-rules?transportTypeId=00000000-0000-4000-8000-000000000001`

```json
{
  "data": {
    "transportTypes": [
      {
        "id": "00000000-0000-4000-8000-000000000001",
        "name": "Sample tricycle",
        "fareRules": [
          {
            "id": "00000000-0000-4000-8000-000000000002",
            "transport_type_id": "00000000-0000-4000-8000-000000000001",
            "rule_name": "Sample base and distance rate",
            "base_fare": 15,
            "included_distance_km": 2,
            "additional_rate_per_km": 5,
            "distance_tiers": null,
            "source_name": "Sample local reference",
            "source_url": "https://example.invalid/fare-reference",
            "effective_date": "2026-01-01",
            "expiration_date": null,
            "status": "verified"
          }
        ]
      }
    ]
  }
}
```

If an active transportation type has no verified current rule, it remains in `transportTypes` with an empty `fareRules` array. Future, expired, rejected, and draft rules are not returned.

## Create and verify a fare rule (administrator)

`POST /api/fare-rules` requires `Authorization: Bearer <Supabase admin access token>`. A new record is always saved as a draft.

```json
{
  "transportTypeId": "00000000-0000-4000-8000-000000000001",
  "ruleName": "Sample base and distance rate",
  "baseFare": 15,
  "includedDistanceKm": 2,
  "additionalRatePerKm": 5,
  "sourceName": "Sample local reference",
  "sourceUrl": "https://example.invalid/fare-reference",
  "effectiveDate": "2026-01-01"
}
```

The create response wraps a draft fare rule in `{ "data": { ... } }`; its status is `draft` and `verified_at` is `null`.

`PATCH /api/fare-rules/00000000-0000-4000-8000-000000000002`

```json
{ "status": "verified" }
```

The update response uses the same fare-rule row shape, with status `verified` and a server-set `verified_at` timestamp.
Fare-rule statuses are `draft`, `verified`, `rejected`, and `retired`. A verified rule's rate/source fields are revised by creating a new draft version; historical values are not overwritten.

## Manage transportation types (administrator)

`POST /api/transport-types`

```json
{ "name": "Sample tricycle", "description": "Made-up example type" }
```

`PATCH /api/transport-types/00000000-0000-4000-8000-000000000001`

```json
{ "isActive": false }
```

`GET /api/admin/transport-types` returns `{ "data": { "transportTypes": [...] } }` and `GET /api/admin/fare-rules` returns `{ "data": { "fareRules": [...] } }`. Both require an administrator token and include inactive/draft/history for authorized management.

## Estimate response

The estimate endpoint returns the provider-derived road route coordinates for display on the OpenStreetMap view.

```json
{
  "data": {
    "transportType": {
      "id": "00000000-0000-4000-8000-000000000001",
      "name": "Sample tricycle"
    },
    "fareRule": {
      "id": "00000000-0000-4000-8000-000000000002",
      "transport_type_id": "00000000-0000-4000-8000-000000000001",
      "rule_name": "Sample base and distance rate",
      "base_fare": 15,
      "included_distance_km": 2,
      "additional_rate_per_km": 5,
      "distance_tiers": null,
      "source_name": "Sample local reference",
      "source_url": "https://example.invalid/fare-reference",
      "effective_date": "2026-01-01",
      "expiration_date": null,
      "status": "verified",
      "verified_at": "2026-01-01T00:00:00.000Z",
      "created_at": "2026-01-01T00:00:00.000Z"
    },
    "pickup": "Sample pickup, Ipil",
    "destination": "Sample destination, Ipil",
    "roadDistanceKm": 4.8,
    "routeCoordinates": [[7.78, 122.58], [7.79, 122.59]],
    "estimatedFare": 29,
    "currency": "PHP",
    "isEstimate": true
  }
}
```

## Estimate

`POST /api/fare-estimates`

```json
{
  "pickup": "Sample pickup, Ipil",
  "destination": "Sample destination, Ipil",
  "transportTypeId": "00000000-0000-4000-8000-000000000001"
}
```

## Save anonymous trip

`POST /api/trips`

```json
{
  "pickup": "Sample pickup, Ipil",
  "destination": "Sample destination, Ipil",
  "transportTypeId": "00000000-0000-4000-8000-000000000001",
  "tripDate": "2026-01-02T08:00:00.000Z"
}
```

The successful response includes `accessToken` once. Keep it private; the database stores only its hash.

```json
{
  "data": {
    "trip": {
      "id": "00000000-0000-4000-8000-000000000003",
      "transport_type_id": "00000000-0000-4000-8000-000000000001",
      "fare_rule_id": "00000000-0000-4000-8000-000000000002",
      "pickup_name": "Sample pickup, Ipil",
      "destination_name": "Sample destination, Ipil",
      "road_distance_km": 4.8,
      "estimated_fare": 29,
      "actual_fare": null,
      "fare_rule_snapshot": { "ruleName": "Sample base and distance rate" },
      "trip_date": "2026-01-02T08:00:00.000Z",
      "created_at": "2026-01-02T08:01:00.000Z"
    },
    "accessToken": "QXNzaWduZWQtZXhhbXBsZS10b2tlbi1ub3QtYS1zZWNyZXQ"
  }
}
```

Subsequent `POST /api/trips` calls may include the same bearer token to associate additional trips with that anonymous session; the API does not return the existing token again. `GET /api/trips` requires `Authorization: Bearer <accessToken>` and returns only matching records. The response omits each record's token hash.

```json
{
  "data": {
    "trips": [
      {
        "id": "00000000-0000-4000-8000-000000000003",
        "transport_type_id": "00000000-0000-4000-8000-000000000001",
        "fare_rule_id": "00000000-0000-4000-8000-000000000002",
        "pickup_name": "Sample pickup, Ipil",
        "destination_name": "Sample destination, Ipil",
        "road_distance_km": 4.8,
        "estimated_fare": 29,
        "actual_fare": null,
        "fare_rule_snapshot": { "ruleName": "Sample base and distance rate" },
        "trip_date": "2026-01-02T08:00:00.000Z",
        "created_at": "2026-01-02T08:01:00.000Z"
      }
    ]
  }
}
```

## Save or correct actual fare

`PATCH /api/trips/00000000-0000-4000-8000-000000000003`

This endpoint requires the bearer token associated with the trip.

```json
{ "actualFare": 28.50 }
```

The owner may call the endpoint again to correct the value. The response includes the updated trip and a neutral fare comparison.

```json
{
  "data": {
    "trip": {
      "id": "00000000-0000-4000-8000-000000000003",
      "transport_type_id": "00000000-0000-4000-8000-000000000001",
      "fare_rule_id": "00000000-0000-4000-8000-000000000002",
      "pickup_name": "Sample pickup, Ipil",
      "destination_name": "Sample destination, Ipil",
      "road_distance_km": 4.8,
      "estimated_fare": 29,
      "actual_fare": 28.5,
      "fare_rule_snapshot": { "ruleName": "Sample base and distance rate" },
      "trip_date": "2026-01-02T08:00:00.000Z",
      "created_at": "2026-01-02T08:01:00.000Z"
    },
    "difference": -0.5,
    "comparison": "lower"
  }
}
```

The comparison is informational only. It does not determine that a driver overcharged.

## AI explanation

`POST /api/ai/fare-explanation`

```json
{
  "question": "How does the included distance affect this fare rule?",
  "transportTypeId": "00000000-0000-4000-8000-000000000001"
}
```

```json
{
  "data": {
    "explanation": "The sample rule includes the first 2 km in its base fare. Additional distance uses the listed per-kilometer rate. This is a calculation explanation, not a finding about any driver's conduct.",
    "context": {
      "fareRule": {
        "ruleName": "Sample base and distance rate",
        "baseFare": 15,
        "includedDistanceKm": 2,
        "additionalRatePerKm": 5,
        "sourceName": "Sample local reference",
        "effectiveDate": "2026-01-01"
      }
    }
  }
}
```

## Error envelope

```json
{
  "error": {
    "code": "NO_APPLICABLE_FARE_RULE",
    "message": "No verified fare rule currently applies to this transportation type."
  }
}
```

# Entity Relationship Diagram

```mermaid
erDiagram
  TRANSPORT_TYPES ||--o{ FARE_RULES : defines
  TRANSPORT_TYPES ||--o{ TRIPS : selected_for
  FARE_RULES ||--o{ TRIPS : snapshot_source

  TRANSPORT_TYPES {
    uuid id PK
    text name
    text description
    boolean is_active
    timestamptz created_at
  }
  FARE_RULES {
    uuid id PK
    uuid transport_type_id FK
    text rule_name
    numeric base_fare
    numeric included_distance_km
    numeric additional_rate_per_km
    jsonb distance_tiers
    text source_name
    text source_url
    date effective_date
    date expiration_date
    text status
    timestamptz verified_at
    timestamptz created_at
  }
  TRIPS {
    uuid id PK
    uuid transport_type_id FK
    uuid fare_rule_id FK
    text session_token_hash
    text pickup_name
    text destination_name
    numeric road_distance_km
    numeric estimated_fare
    numeric actual_fare
    jsonb fare_rule_snapshot
    timestamptz trip_date
    timestamptz created_at
  }
```

Foreign-key deletes must not erase rules referenced by trip history. Disable transportation types and retire rules rather than deleting historical records. RLS is enabled on all three tables without public policies.

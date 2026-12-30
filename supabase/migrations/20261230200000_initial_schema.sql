CREATE TABLE public.transport_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT transport_types_name_not_blank CHECK (length(btrim(name)) > 0)
);

CREATE UNIQUE INDEX transport_types_name_unique_ci
  ON public.transport_types (lower(name));

CREATE TABLE public.fare_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transport_type_id uuid NOT NULL
    REFERENCES public.transport_types(id) ON DELETE RESTRICT,
  rule_name text NOT NULL,
  base_fare numeric(12, 2),
  included_distance_km numeric(10, 3),
  additional_rate_per_km numeric(12, 4),
  distance_tiers jsonb,
  source_name text NOT NULL,
  source_url text NOT NULL,
  effective_date date NOT NULL,
  expiration_date date,
  status text NOT NULL DEFAULT 'draft',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fare_rules_name_not_blank CHECK (length(btrim(rule_name)) > 0),
  CONSTRAINT fare_rules_source_name_not_blank CHECK (length(btrim(source_name)) > 0),
  CONSTRAINT fare_rules_source_url_not_blank CHECK (length(btrim(source_url)) > 0),
  CONSTRAINT fare_rules_status_valid CHECK (status IN ('draft', 'verified', 'rejected', 'retired')),
  CONSTRAINT fare_rules_dates_valid CHECK (
    expiration_date IS NULL OR expiration_date >= effective_date
  ),
  CONSTRAINT fare_rules_nonnegative_values CHECK (
    (base_fare IS NULL OR base_fare >= 0)
    AND (included_distance_km IS NULL OR included_distance_km >= 0)
    AND (additional_rate_per_km IS NULL OR additional_rate_per_km >= 0)
  ),
  CONSTRAINT fare_rules_formula_valid CHECK (
    (
      base_fare IS NOT NULL
      AND included_distance_km IS NOT NULL
      AND additional_rate_per_km IS NOT NULL
      AND distance_tiers IS NULL
    )
    OR
    (
      base_fare IS NULL
      AND included_distance_km IS NULL
      AND additional_rate_per_km IS NULL
      AND CASE
        WHEN jsonb_typeof(distance_tiers) = 'array'
          THEN jsonb_array_length(distance_tiers) > 0
        ELSE false
      END
    )
  ),
  CONSTRAINT fare_rules_verified_timestamp CHECK (
    (status = 'verified' AND verified_at IS NOT NULL)
    OR (status IN ('draft', 'rejected') AND verified_at IS NULL)
    OR status = 'retired'
  )
);

CREATE INDEX fare_rules_public_lookup
  ON public.fare_rules (transport_type_id, effective_date DESC)
  WHERE status = 'verified';
CREATE UNIQUE INDEX fare_rules_verified_effective_date_unique
  ON public.fare_rules (transport_type_id, effective_date)
  WHERE status = 'verified';

CREATE FUNCTION public.prevent_overlapping_verified_fare_rules()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'verified' THEN
    PERFORM 1
    FROM public.transport_types
    WHERE id = NEW.transport_type_id
    FOR UPDATE;
    IF EXISTS (
      SELECT 1
      FROM public.fare_rules existing
      WHERE existing.transport_type_id = NEW.transport_type_id
        AND existing.status = 'verified'
        AND existing.id <> NEW.id
        AND daterange(existing.effective_date, existing.expiration_date, '[]')
          && daterange(NEW.effective_date, NEW.expiration_date, '[]')
    ) THEN
      RAISE EXCEPTION 'Verified fare-rule date ranges cannot overlap.'
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER fare_rules_no_verified_date_overlap
  BEFORE INSERT OR UPDATE OF transport_type_id, effective_date, expiration_date, status
  ON public.fare_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_overlapping_verified_fare_rules();

CREATE FUNCTION public.revise_verified_fare_rule(
  p_rule_id uuid,
  p_rule_name text,
  p_base_fare numeric,
  p_included_distance_km numeric,
  p_additional_rate_per_km numeric,
  p_distance_tiers jsonb,
  p_source_name text,
  p_source_url text,
  p_effective_date date,
  p_expiration_date date
)
RETURNS public.fare_rules
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  old_rule public.fare_rules;
  new_rule public.fare_rules;
BEGIN
  SELECT * INTO old_rule
  FROM public.fare_rules
  WHERE id = p_rule_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fare rule was not found.';
  END IF;

  IF old_rule.status <> 'verified' THEN
    RAISE EXCEPTION 'Only a verified fare rule can be revised.';
  END IF;

  IF p_effective_date <= old_rule.effective_date THEN
    RAISE EXCEPTION 'A revision must have a later effective date.';
  END IF;

  IF old_rule.expiration_date IS NULL
     OR old_rule.expiration_date >= p_effective_date THEN
    UPDATE public.fare_rules
    SET expiration_date = p_effective_date - 1
    WHERE id = p_rule_id;
  END IF;

  INSERT INTO public.fare_rules (
    transport_type_id,
    rule_name,
    base_fare,
    included_distance_km,
    additional_rate_per_km,
    distance_tiers,
    source_name,
    source_url,
    effective_date,
    expiration_date,
    status,
    verified_at
  ) VALUES (
    old_rule.transport_type_id,
    p_rule_name,
    p_base_fare,
    p_included_distance_km,
    p_additional_rate_per_km,
    p_distance_tiers,
    p_source_name,
    p_source_url,
    p_effective_date,
    p_expiration_date,
    'draft',
    NULL
  )
  RETURNING * INTO new_rule;

  RETURN new_rule;
END;
$$;

CREATE TABLE public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transport_type_id uuid NOT NULL
    REFERENCES public.transport_types(id) ON DELETE RESTRICT,
  fare_rule_id uuid NOT NULL
    REFERENCES public.fare_rules(id) ON DELETE RESTRICT,
  session_token_hash text NOT NULL,
  pickup_name text NOT NULL,
  destination_name text NOT NULL,
  road_distance_km numeric(10, 3) NOT NULL,
  estimated_fare numeric(12, 2) NOT NULL,
  actual_fare numeric(12, 2),
  fare_rule_snapshot jsonb NOT NULL,
  trip_date timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trips_token_hash_not_blank CHECK (length(session_token_hash) > 0),
  CONSTRAINT trips_pickup_not_blank CHECK (length(btrim(pickup_name)) > 0),
  CONSTRAINT trips_destination_not_blank CHECK (length(btrim(destination_name)) > 0),
  CONSTRAINT trips_nonnegative_values CHECK (
    road_distance_km >= 0
    AND estimated_fare >= 0
    AND (actual_fare IS NULL OR actual_fare >= 0)
  ),
  CONSTRAINT trips_snapshot_object CHECK (jsonb_typeof(fare_rule_snapshot) = 'object')
);

CREATE INDEX trips_session_token_hash_lookup ON public.trips (session_token_hash);
CREATE INDEX trips_created_at_lookup ON public.trips (created_at DESC);

ALTER TABLE public.transport_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fare_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.transport_types, public.fare_rules, public.trips FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revise_verified_fare_rule(uuid, text, numeric, numeric, numeric, jsonb, text, text, date, date)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revise_verified_fare_rule(uuid, text, numeric, numeric, numeric, jsonb, text, text, date, date)
  TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.transport_types, public.fare_rules TO service_role;
GRANT SELECT, INSERT ON public.trips TO service_role;

COMMENT ON TABLE public.transport_types IS 'PAMASAHE transportation modes; access is through the server API.';
COMMENT ON TABLE public.fare_rules IS 'Officially sourced fare rules with effective dates and immutable trip snapshots.';
COMMENT ON TABLE public.trips IS 'Anonymous passenger trips; session_token_hash stores only a bearer-token hash.';

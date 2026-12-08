CREATE TABLE IF NOT EXISTS home_care_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE RESTRICT,
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
  package_id UUID NOT NULL,
  invoice_id UUID NOT NULL UNIQUE REFERENCES invoices(id) ON DELETE RESTRICT,
  idempotency_key VARCHAR(150) NOT NULL,
  billing_option VARCHAR(16) NOT NULL CHECK (billing_option IN ('MONTHLY','ANNUAL','ONE_TIME')),
  purchase_type VARCHAR(16) NOT NULL CHECK (purchase_type IN ('SUBSCRIPTION','ONE_TIME')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  validity_days INTEGER NOT NULL CHECK (validity_days > 0),
  status VARCHAR(24) NOT NULL DEFAULT 'PAYMENT_PENDING'
    CHECK (status IN ('PAYMENT_PENDING','ACTIVE','PAID_READY','EXPIRED','CANCELLED','REFUNDED')),
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  terms_accepted_at TIMESTAMPTZ,
  package_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (society_id, resident_id, idempotency_key),
  FOREIGN KEY (package_id,society_id) REFERENCES home_care_packages(id,society_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS home_care_purchases_resident_status_idx
  ON home_care_purchases (society_id,resident_id,status,expires_at DESC);

CREATE TABLE IF NOT EXISTS home_care_purchase_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES home_care_purchases(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES home_care_services(id) ON DELETE RESTRICT,
  visit_limit INTEGER CHECK (visit_limit IS NULL OR visit_limit > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  visit_frequency VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (purchase_id,service_id)
);

CREATE TABLE IF NOT EXISTS home_care_service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  purchase_id UUID NOT NULL REFERENCES home_care_purchases(id) ON DELETE RESTRICT,
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE RESTRICT,
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
  entitlement_id UUID NOT NULL REFERENCES home_care_purchase_entitlements(id) ON DELETE RESTRICT,
  reference VARCHAR(32) NOT NULL,
  idempotency_key VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  preferred_visit_date DATE,
  preferred_time VARCHAR(80),
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','UNDER_REVIEW','ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED')),
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (society_id,reference),
  UNIQUE (society_id,resident_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS home_care_service_requests_resident_idx
  ON home_care_service_requests (society_id,resident_id,created_at DESC);


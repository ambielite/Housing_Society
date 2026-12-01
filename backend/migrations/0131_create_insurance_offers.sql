CREATE TABLE IF NOT EXISTS insurance_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  partner_type VARCHAR(16) NOT NULL CHECK (partner_type IN ('INSURER', 'BROKER')),
  contact_person_name VARCHAR(160),
  official_email VARCHAR(255),
  official_phone VARCHAR(32),
  website TEXT,
  provider_logo_url TEXT,
  categories TEXT[] NOT NULL DEFAULT '{}',
  verification_status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  disclosure_text TEXT NOT NULL DEFAULT '',
  commission_disclosure TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, society_id)
);
CREATE INDEX IF NOT EXISTS insurance_partners_society_active_idx
  ON insurance_partners (society_id, is_active, verification_status, name);

CREATE TABLE IF NOT EXISTS insurance_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  insurance_category VARCHAR(80) NOT NULL,
  coverage_details TEXT NOT NULL DEFAULT '',
  benefits TEXT NOT NULL DEFAULT '',
  eligibility_criteria TEXT NOT NULL DEFAULT '',
  exclusions TEXT NOT NULL DEFAULT '',
  pricing_details TEXT,
  pricing_verified BOOLEAN NOT NULL DEFAULT false,
  discount_details TEXT,
  discount_verified BOOLEAN NOT NULL DEFAULT false,
  policy_term TEXT,
  start_date TIMESTAMPTZ NOT NULL,
  expiry_date TIMESTAMPTZ NOT NULL,
  policy_document_url TEXT,
  terms_and_conditions TEXT NOT NULL DEFAULT '',
  resident_disclosure TEXT NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'PUBLISHED', 'PAUSED', 'EXPIRED', 'ARCHIVED')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (expiry_date > start_date),
  UNIQUE (id, society_id),
  UNIQUE (id, partner_id, society_id),
  FOREIGN KEY (partner_id, society_id) REFERENCES insurance_partners(id, society_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS insurance_offers_society_status_dates_idx
  ON insurance_offers (society_id, status, start_date, expiry_date);
CREATE INDEX IF NOT EXISTS insurance_offers_partner_idx ON insurance_offers (partner_id, society_id);

CREATE UNIQUE INDEX IF NOT EXISTS residents_id_society_id_insurance_fk_idx ON residents (id, society_id);

CREATE TABLE IF NOT EXISTS insurance_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES insurance_offers(id) ON DELETE RESTRICT,
  partner_id UUID NOT NULL,
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  status VARCHAR(32) NOT NULL DEFAULT 'REQUESTED'
    CHECK (status IN ('REQUESTED', 'SHARED_WITH_PARTNER', 'CONTACTED', 'COMPLETED', 'CANCELLED')),
  consent_given BOOLEAN NOT NULL DEFAULT false CHECK (consent_given = true),
  consent_text_version VARCHAR(40) NOT NULL,
  consent_text TEXT NOT NULL,
  consent_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  consent_timestamp TIMESTAMPTZ NOT NULL,
  contact_information_shared_at TIMESTAMPTZ,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_status_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at TIMESTAMPTZ,
  follow_up_at TIMESTAMPTZ,
  administrative_notes TEXT,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (offer_id, society_id) REFERENCES insurance_offers(id, society_id) ON DELETE RESTRICT,
  FOREIGN KEY (offer_id, partner_id, society_id) REFERENCES insurance_offers(id, partner_id, society_id) ON DELETE RESTRICT,
  FOREIGN KEY (partner_id, society_id) REFERENCES insurance_partners(id, society_id) ON DELETE RESTRICT,
  FOREIGN KEY (resident_id, society_id) REFERENCES residents(id, society_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS insurance_referrals_society_status_date_idx
  ON insurance_referrals (society_id, status, requested_at DESC);
CREATE INDEX IF NOT EXISTS insurance_referrals_offer_idx ON insurance_referrals (offer_id, society_id);
CREATE INDEX IF NOT EXISTS insurance_referrals_resident_idx ON insurance_referrals (user_id, society_id, requested_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS insurance_referrals_one_active_request_idx
  ON insurance_referrals (offer_id, user_id) WHERE status IN ('REQUESTED', 'SHARED_WITH_PARTNER', 'CONTACTED');

CREATE TABLE IF NOT EXISTS insurance_referral_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id UUID NOT NULL REFERENCES insurance_referrals(id) ON DELETE CASCADE,
  previous_status VARCHAR(32),
  new_status VARCHAR(32) NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  administrative_note TEXT
);
CREATE INDEX IF NOT EXISTS insurance_referral_history_referral_idx
  ON insurance_referral_history (referral_id, changed_at DESC);

INSERT INTO permissions (code, name, module, action, description) VALUES
  ('INSURANCE_READ', 'View insurance management', 'INSURANCE', 'READ', 'View insurance partners, offers, and referrals'),
  ('INSURANCE_CREATE', 'Create insurance records', 'INSURANCE', 'CREATE', 'Create insurance partners and offers'),
  ('INSURANCE_UPDATE', 'Update insurance records', 'INSURANCE', 'UPDATE', 'Edit insurance records and manage referrals'),
  ('INSURANCE_DELETE', 'Archive insurance records', 'INSURANCE', 'DELETE', 'Archive insurance offers and deactivate partners')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.code = 'SUPER_ADMIN' AND r.society_id IS NULL AND p.code LIKE 'INSURANCE_%'
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.code = 'SOCIETY_ADMIN' AND r.society_id IS NULL
  AND p.code IN ('INSURANCE_READ', 'INSURANCE_CREATE', 'INSURANCE_UPDATE', 'INSURANCE_DELETE')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.code = 'VIEW_ONLY' AND r.society_id IS NULL AND p.code = 'INSURANCE_READ'
ON CONFLICT DO NOTHING;

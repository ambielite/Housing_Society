-- Extend the existing Classifieds records for property listings and lead tracking.
ALTER TYPE enum_community_classifieds_status ADD VALUE IF NOT EXISTS 'NEEDS_CORRECTION';
ALTER TYPE enum_community_classifieds_status ADD VALUE IF NOT EXISTS 'PAUSED';
ALTER TYPE enum_community_classifieds_status ADD VALUE IF NOT EXISTS 'RENTED';
ALTER TYPE enum_community_classifieds_status ADD VALUE IF NOT EXISTS 'WITHDRAWN';
ALTER TABLE community_classifieds
  ADD COLUMN IF NOT EXISTS is_property_listing BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS property_type VARCHAR(24),
  ADD COLUMN IF NOT EXISTS tower_id UUID REFERENCES towers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES units(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tower_name VARCHAR(160),
  ADD COLUMN IF NOT EXISTS unit_number VARCHAR(80),
  ADD COLUMN IF NOT EXISTS bhk VARCHAR(20),
  ADD COLUMN IF NOT EXISTS carpet_area DECIMAL(12,2) CHECK (carpet_area IS NULL OR carpet_area >= 0),
  ADD COLUMN IF NOT EXISTS furnishing_status VARCHAR(24),
  ADD COLUMN IF NOT EXISTS monthly_rent DECIMAL(12,2) CHECK (monthly_rent IS NULL OR monthly_rent >= 0),
  ADD COLUMN IF NOT EXISTS sale_price DECIMAL(12,2) CHECK (sale_price IS NULL OR sale_price >= 0),
  ADD COLUMN IF NOT EXISTS security_deposit DECIMAL(12,2) CHECK (security_deposit IS NULL OR security_deposit >= 0),
  ADD COLUMN IF NOT EXISTS availability_date DATE,
  ADD COLUMN IF NOT EXISTS owner_authorization_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS contact_preference VARCHAR(24) NOT NULL DEFAULT 'IN_APP',
  ADD COLUMN IF NOT EXISTS amenities TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS additional_terms TEXT,
  ADD COLUMN IF NOT EXISTS moderation_updated_at TIMESTAMPTZ;
ALTER TABLE community_classifieds ADD COLUMN IF NOT EXISTS rented_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS community_classifieds_property_search_idx
  ON community_classifieds (society_id, category, status, availability_date)
  WHERE is_property_listing = true;
CREATE INDEX IF NOT EXISTS community_classifieds_tower_idx
  ON community_classifieds (tower_id) WHERE tower_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS community_classifieds_unit_idx
  ON community_classifieds (unit_id) WHERE unit_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS community_classified_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classified_id UUID NOT NULL REFERENCES community_classifieds(id) ON DELETE CASCADE,
  previous_status VARCHAR(32),
  new_status VARCHAR(32) NOT NULL,
  moderation_note TEXT,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_classified_history_listing_idx
  ON community_classified_history (classified_id, changed_at DESC);

CREATE TABLE IF NOT EXISTS property_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classified_id UUID NOT NULL REFERENCES community_classifieds(id) ON DELETE CASCADE,
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  message TEXT,
  requested_visit BOOLEAN NOT NULL DEFAULT false,
  consent_given BOOLEAN NOT NULL DEFAULT false CHECK (consent_given = true),
  consent_text_version VARCHAR(40) NOT NULL,
  consent_text TEXT NOT NULL,
  consent_timestamp TIMESTAMPTZ NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'NEW'
    CHECK (status IN ('NEW','CONTACTED','VISIT_SCHEDULED','NEGOTIATION','CONVERTED','CLOSED_LOST','CANCELLED')),
  follow_up_notes TEXT,
  assigned_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  last_updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (classified_id) REFERENCES community_classifieds(id) ON DELETE CASCADE,
  FOREIGN KEY (resident_id) REFERENCES residents(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS property_inquiries_society_status_idx
  ON property_inquiries (society_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS property_inquiries_listing_idx
  ON property_inquiries (classified_id, created_at DESC);
CREATE INDEX IF NOT EXISTS property_inquiries_resident_idx
  ON property_inquiries (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS property_inquiries_one_open_per_resident_idx
  ON property_inquiries (classified_id, user_id)
  WHERE status NOT IN ('CANCELLED','CLOSED_LOST');

CREATE TABLE IF NOT EXISTS property_inquiry_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id UUID NOT NULL REFERENCES property_inquiries(id) ON DELETE CASCADE,
  previous_status VARCHAR(24),
  new_status VARCHAR(24) NOT NULL,
  note TEXT,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS property_inquiry_history_inquiry_idx
  ON property_inquiry_history (inquiry_id, changed_at DESC);

CREATE TABLE IF NOT EXISTS property_listing_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classified_id UUID NOT NULL REFERENCES community_classifieds(id) ON DELETE CASCADE,
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reason VARCHAR(80) NOT NULL,
  details TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','REVIEWED','DISMISSED')),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (classified_id) REFERENCES community_classifieds(id) ON DELETE CASCADE,
  FOREIGN KEY (resident_id) REFERENCES residents(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS property_listing_reports_society_status_idx
  ON property_listing_reports (society_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS property_listing_reports_one_open_per_resident_idx
  ON property_listing_reports (classified_id,user_id) WHERE status='OPEN';


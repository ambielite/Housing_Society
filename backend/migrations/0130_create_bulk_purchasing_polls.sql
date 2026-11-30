CREATE TABLE IF NOT EXISTS bulk_purchase_polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  estimated_unit_price NUMERIC(12, 2),
  minimum_order_quantity INTEGER,
  voting_starts_at TIMESTAMPTZ NOT NULL,
  voting_ends_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PUBLISHED'
    CHECK (status IN ('PUBLISHED', 'CLOSED', 'APPROVED', 'NOT_PROCEEDING', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (estimated_unit_price IS NULL OR estimated_unit_price >= 0),
  CHECK (minimum_order_quantity IS NULL OR minimum_order_quantity > 0),
  CHECK (voting_ends_at > voting_starts_at)
);

CREATE INDEX IF NOT EXISTS bulk_purchase_polls_society_status_dates_idx
  ON bulk_purchase_polls (society_id, status, voting_starts_at, voting_ends_at);

CREATE TABLE IF NOT EXISTS bulk_purchase_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES bulk_purchase_polls(id) ON DELETE CASCADE,
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice VARCHAR(20) NOT NULL CHECK (choice IN ('INTERESTED', 'NOT_INTERESTED')),
  opinion TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poll_id, user_id)
);

CREATE INDEX IF NOT EXISTS bulk_purchase_responses_poll_idx
  ON bulk_purchase_responses (poll_id, society_id);

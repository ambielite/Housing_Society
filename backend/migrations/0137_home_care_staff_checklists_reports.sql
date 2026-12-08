CREATE TABLE IF NOT EXISTS home_care_service_checklist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES home_care_services(id) ON DELETE CASCADE,
  label VARCHAR(240) NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_required BOOLEAN NOT NULL DEFAULT true,
  evidence_required BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(service_id,display_order)
);

CREATE TABLE IF NOT EXISTS home_care_service_checklist_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES home_care_service_requests(id) ON DELETE CASCADE,
  checklist_item_id UUID NOT NULL REFERENCES home_care_service_checklist_items(id) ON DELETE RESTRICT,
  outcome VARCHAR(24) NOT NULL CHECK (outcome IN ('OK','ISSUE_FOUND','NOT_ACCESSIBLE','NOT_APPLICABLE')),
  observation TEXT,
  notes TEXT,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(request_id,checklist_item_id)
);

CREATE TABLE IF NOT EXISTS home_care_task_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES home_care_service_requests(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL REFERENCES home_care_service_request_assignments(id) ON DELETE CASCADE,
  checklist_item_id UUID REFERENCES home_care_service_checklist_items(id) ON DELETE SET NULL,
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  original_name VARCHAR(255),
  mime_type VARCHAR(120) NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  caption VARCHAR(500),
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS home_care_inspection_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES home_care_service_requests(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL REFERENCES home_care_service_request_assignments(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  summary TEXT NOT NULL,
  follow_up_actions TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED'
    CHECK (status IN ('SUBMITTED','CORRECTIONS_REQUESTED','REJECTED','APPROVED','PUBLISHED')),
  report_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(request_id,revision)
);

CREATE TABLE IF NOT EXISTS home_care_report_review_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  report_id UUID NOT NULL REFERENCES home_care_inspection_reports(id) ON DELETE CASCADE,
  decision VARCHAR(24) NOT NULL CHECK (decision IN ('CORRECTIONS_REQUESTED','REJECTED','APPROVED','PUBLISHED')),
  reason TEXT,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS home_care_checklist_items_service_idx
  ON home_care_service_checklist_items(society_id,service_id,display_order);
CREATE INDEX IF NOT EXISTS home_care_task_media_request_idx
  ON home_care_task_media(society_id,request_id,uploaded_at);
CREATE INDEX IF NOT EXISTS home_care_inspection_reports_review_idx
  ON home_care_inspection_reports(society_id,status,submitted_at DESC);

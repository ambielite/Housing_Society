ALTER TABLE home_care_service_requests
  DROP CONSTRAINT IF EXISTS home_care_service_requests_status_check;

ALTER TABLE home_care_service_requests
  ADD CONSTRAINT home_care_service_requests_status_check
  CHECK (status IN ('PENDING','ACCEPTED','REJECTED','UNDER_REVIEW','ASSIGNED','ACCEPTED_BY_STAFF','IN_PROGRESS','WORK_SUBMITTED','REWORK_REQUIRED','COMPLETED','CANCELLED'));

CREATE TABLE IF NOT EXISTS home_care_service_request_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES home_care_service_requests(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
  assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  scheduled_visit_at TIMESTAMPTZ,
  assignment_notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  ended_at TIMESTAMPTZ,
  ended_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((is_active AND ended_at IS NULL) OR NOT is_active)
);

CREATE UNIQUE INDEX IF NOT EXISTS home_care_one_active_assignment_per_request_idx
  ON home_care_service_request_assignments(request_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS home_care_assignments_staff_idx
  ON home_care_service_request_assignments(society_id,staff_id,is_active,assigned_at DESC);

CREATE TABLE IF NOT EXISTS home_care_staff_task_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES home_care_service_requests(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL REFERENCES home_care_service_request_assignments(id) ON DELETE CASCADE,
  previous_status VARCHAR(24),
  new_status VARCHAR(24) NOT NULL,
  reason TEXT,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS home_care_staff_task_status_request_idx
  ON home_care_staff_task_status_history(society_id,request_id,created_at ASC);

ALTER TABLE home_care_service_requests
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

ALTER TABLE home_care_service_requests
  DROP CONSTRAINT IF EXISTS home_care_service_requests_status_check;

-- Keep legacy values valid for existing records; the current admin API only
-- offers Pending -> Accepted or Rejected until later workflow phases exist.
ALTER TABLE home_care_service_requests
  ADD CONSTRAINT home_care_service_requests_status_check
  CHECK (status IN ('PENDING','ACCEPTED','REJECTED','UNDER_REVIEW','ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED'));

CREATE TABLE IF NOT EXISTS home_care_service_request_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES home_care_service_requests(id) ON DELETE CASCADE,
  previous_status VARCHAR(24),
  new_status VARCHAR(24) NOT NULL,
  reason TEXT,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS home_care_service_requests_admin_list_idx
  ON home_care_service_requests (society_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS home_care_service_request_history_request_idx
  ON home_care_service_request_history (society_id,request_id,created_at ASC);

INSERT INTO home_care_service_request_history
  (society_id,request_id,previous_status,new_status,reason,created_at)
SELECT r.society_id,r.id,NULL,COALESCE(item->>'status',r.status),item->>'reason',
       COALESCE(NULLIF(item->>'at','')::timestamptz,r.created_at)
  FROM home_care_service_requests r
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(r.status_history,'[]'::jsonb)) item
 WHERE NOT EXISTS (
   SELECT 1 FROM home_care_service_request_history h
    WHERE h.request_id=r.id AND h.new_status=COALESCE(item->>'status',r.status)
      AND h.created_at=COALESCE(NULLIF(item->>'at','')::timestamptz,r.created_at)
 );

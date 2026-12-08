ALTER TABLE home_care_task_media
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS home_care_task_media_active_request_idx
  ON home_care_task_media(society_id, request_id, uploaded_at)
  WHERE deleted_at IS NULL;

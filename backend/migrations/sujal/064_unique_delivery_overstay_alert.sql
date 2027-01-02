-- A visitor pass can generate only one automatic overstay alert.
CREATE UNIQUE INDEX IF NOT EXISTS idx_overstay_alerts_visitor_pass_unique
  ON overstay_alerts(visitor_pass_id);

-- Prevent duplicate in-app delivery alerts if multiple scheduler workers run.
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_overstay_alert_unique
  ON notifications(reference_type, reference_id, channel)
  WHERE reference_type = 'OVERSTAY_ALERT';

CREATE TABLE notification_push_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    token TEXT NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    identifier_type VARCHAR(12) NOT NULL DEFAULT 'FID'
        CHECK (identifier_type IN ('FID', 'TOKEN')),
    platform VARCHAR(16) NOT NULL CHECK (platform IN ('android', 'ios')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX notification_push_devices_user_active_idx
    ON notification_push_devices (society_id, user_id)
    WHERE is_active = true;

CREATE TABLE notification_push_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES notification_push_devices(id) ON DELETE CASCADE,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL,
    fcm_message_id TEXT,
    last_error TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (notification_id, device_id)
);

CREATE INDEX notification_push_deliveries_pending_idx
    ON notification_push_deliveries (next_attempt_at, created_at)
    WHERE status = 'PENDING';

CREATE TABLE notification_realtime_events (
    notification_id UUID PRIMARY KEY REFERENCES notifications(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    available_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ
);

CREATE INDEX notification_realtime_events_pending_idx
    ON notification_realtime_events (created_at)
    WHERE published_at IS NULL;

CREATE FUNCTION enqueue_mobile_notification_delivery() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.channel = 'IN_APP' AND NEW.status <> 'CANCELLED' THEN
        INSERT INTO notification_realtime_events (notification_id, user_id, available_at)
        VALUES (NEW.id, NEW.user_id, COALESCE(NEW.scheduled_at, now()))
        ON CONFLICT (notification_id) DO NOTHING;

        INSERT INTO notification_push_deliveries (notification_id, device_id, next_attempt_at)
        SELECT NEW.id, device.id, COALESCE(NEW.scheduled_at, now())
          FROM notification_push_devices device
         WHERE device.user_id = NEW.user_id
           AND device.society_id = NEW.society_id
           AND device.is_active = true
        ON CONFLICT (notification_id, device_id) DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notifications_enqueue_mobile_delivery
AFTER INSERT ON notifications
FOR EACH ROW
EXECUTE FUNCTION enqueue_mobile_notification_delivery();

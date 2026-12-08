UPDATE notifications notification
SET message = CASE notification.title
  WHEN 'Home Care task accepted' THEN staff.first_name || ' ' || COALESCE(staff.last_name, '') ||
    ' accepted Home Care request ' || request.id::text || '.'
  WHEN 'Home Care work started' THEN staff.first_name || ' ' || COALESCE(staff.last_name, '') ||
    ' started work on Home Care request ' || request.id::text || '.'
END,
updated_at = now()
FROM home_care_service_requests request
JOIN home_care_service_request_assignments assignment
  ON assignment.request_id = request.id
  AND assignment.society_id = request.society_id
  AND assignment.is_active
JOIN staff ON staff.id = assignment.staff_id
WHERE notification.reference_type = 'HOME_CARE_SERVICE_REQUEST'
  AND notification.reference_id = request.id
  AND notification.title IN ('Home Care task accepted', 'Home Care work started')
  AND staff.first_name IS NOT NULL;

INSERT INTO permissions (code, name, module, action, description)
VALUES ('SOCIETY_CREATE', 'Create society', 'SOCIETY', 'CREATE', 'Create a society and receive its initial admin access')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'SOCIETY_ADMIN'
  AND r.society_id IS NULL
  AND p.code = 'SOCIETY_CREATE'
ON CONFLICT DO NOTHING;

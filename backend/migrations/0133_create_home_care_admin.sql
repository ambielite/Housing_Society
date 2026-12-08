CREATE TABLE IF NOT EXISTS home_care_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  code VARCHAR(80) NOT NULL,
  category VARCHAR(80) NOT NULL,
  short_description VARCHAR(300) NOT NULL,
  description TEXT NOT NULL,
  image_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  pricing_type VARCHAR(24) NOT NULL DEFAULT 'MONTHLY_ANNUAL'
    CHECK (pricing_type IN ('MONTHLY_ANNUAL','MONTHLY','ANNUAL','ONE_TIME')),
  monthly_price NUMERIC(12,2),
  annual_price NUMERIC(12,2),
  one_time_price NUMERIC(12,2),
  validity_days INTEGER NOT NULL CHECK (validity_days > 0),
  renewal_eligible BOOLEAN NOT NULL DEFAULT false,
  renewal_months INTEGER CHECK (renewal_months IS NULL OR renewal_months > 0),
  promotion JSONB,
  terms TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','INACTIVE')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (society_id, code),
  UNIQUE (id, society_id),
  CHECK ((pricing_type NOT IN ('MONTHLY_ANNUAL','MONTHLY') OR monthly_price IS NOT NULL) AND
         (pricing_type NOT IN ('MONTHLY_ANNUAL','ANNUAL') OR annual_price IS NOT NULL) AND
         (pricing_type <> 'ONE_TIME' OR one_time_price IS NOT NULL)),
  CHECK ((monthly_price IS NULL OR monthly_price >= 0) AND (annual_price IS NULL OR annual_price >= 0) AND
         (one_time_price IS NULL OR one_time_price >= 0)),
  CHECK ((pricing_type IN ('MONTHLY_ANNUAL','MONTHLY') OR monthly_price IS NULL) AND
         (pricing_type IN ('MONTHLY_ANNUAL','ANNUAL') OR annual_price IS NULL) AND
         (pricing_type = 'ONE_TIME' OR one_time_price IS NULL)),
  CHECK (NOT renewal_eligible OR renewal_months IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS home_care_packages_society_status_order_idx
  ON home_care_packages (society_id,status,display_order,updated_at DESC);
CREATE INDEX IF NOT EXISTS home_care_packages_society_category_idx
  ON home_care_packages (society_id,category);

CREATE TABLE IF NOT EXISTS home_care_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  code VARCHAR(80) NOT NULL,
  description TEXT,
  category VARCHAR(80) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  evidence_required BOOLEAN NOT NULL DEFAULT false,
  report_required BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (society_id,code),
  UNIQUE (id,society_id)
);
CREATE INDEX IF NOT EXISTS home_care_services_society_active_category_idx
  ON home_care_services (society_id,is_active,category,name);

CREATE TABLE IF NOT EXISTS home_care_package_services (
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  package_id UUID NOT NULL,
  service_id UUID NOT NULL,
  is_included BOOLEAN NOT NULL DEFAULT true,
  visit_limit INTEGER CHECK (visit_limit IS NULL OR visit_limit > 0),
  visit_frequency VARCHAR(120),
  evidence_required BOOLEAN NOT NULL DEFAULT false,
  report_required BOOLEAN NOT NULL DEFAULT false,
  entitlement_notes TEXT,
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (package_id,service_id),
  FOREIGN KEY (package_id,society_id) REFERENCES home_care_packages(id,society_id) ON DELETE CASCADE,
  FOREIGN KEY (service_id,society_id) REFERENCES home_care_services(id,society_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS home_care_package_services_society_service_idx
  ON home_care_package_services (society_id,service_id);

CREATE TABLE IF NOT EXISTS home_care_package_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  package_id UUID NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(32) NOT NULL,
  before_data JSONB,
  after_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (package_id,society_id) REFERENCES home_care_packages(id,society_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS home_care_package_history_package_date_idx
  ON home_care_package_history (society_id,package_id,created_at DESC);

INSERT INTO permissions (code,name,module,action,description) VALUES
 ('HOME_CARE_READ','View Home Care package management','HOME_CARE','READ','View Home Care packages, services, and dashboard'),
 ('HOME_CARE_CREATE','Create Home Care packages and services','HOME_CARE','CREATE','Create Home Care packages and service definitions'),
 ('HOME_CARE_UPDATE','Update Home Care packages and services','HOME_CARE','UPDATE','Edit packages, service associations, and publication status')
ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='SUPER_ADMIN' AND r.society_id IS NULL AND p.code LIKE 'HOME_CARE_%'
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='SOCIETY_ADMIN' AND r.society_id IS NULL AND p.code IN ('HOME_CARE_READ','HOME_CARE_CREATE','HOME_CARE_UPDATE')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='VIEW_ONLY' AND r.society_id IS NULL AND p.code='HOME_CARE_READ'
ON CONFLICT DO NOTHING;

-- Initial editable package and service records, scoped to each society that
-- exists when this migration runs. They are deliberately created as Draft.
INSERT INTO home_care_services (society_id,name,code,description,category,evidence_required,report_required)
SELECT s.id,v.name,v.code,v.description,v.category,v.evidence_required,v.report_required
FROM societies s CROSS JOIN (VALUES
 ('Scheduled Home Safety Inspection','scheduled-home-safety-inspection','Scheduled property inspection.','INSPECTION',true,true),
 ('Photo and Video Inspection Report','photo-video-inspection-report','15-point photo and video condition report.','REPORT',true,true),
 ('Post and Courier Collection','post-courier-collection','Collect and coordinate post and courier deliveries.','PROPERTY_CARE',false,false),
 ('Society Notice Collection','society-notice-collection','Collect society notices and share them with the homeowner.','LIAISON',false,false),
 ('Local Society Liaison','local-society-liaison','Coordinate local society and meter matters.','LIAISON',false,false),
 ('Home Airing and Dust Wipe-Down','home-airing-dust-wipe-down','Air the home and wipe accessible dusty surfaces.','PROPERTY_CARE',false,false),
 ('Ready Home Preparation','ready-home-preparation','Prepare the home before the homeowner arrives.','PROPERTY_CARE',false,false),
 ('Repair and Vendor Supervision','repair-vendor-supervision','Coordinate repairs and supervise vendors.','MAINTENANCE',true,false),
 ('Rental Listing Assistance','rental-listing-assistance','Prepare property listing photos and targeted digital advertisements.','RENTAL_HANDOVER',true,false),
 ('Verified Agent and Viewing Coordination','verified-agent-viewing-coordination','Coordinate verified agents and property viewings.','RENTAL_HANDOVER',false,false),
 ('Society NOC and Tenant Onboarding','society-noc-tenant-onboarding','Assist with society NOC and tenant onboarding.','RENTAL_HANDOVER',false,false),
 ('Move-In/Move-Out Condition Report','move-condition-report','Record property condition and meter readings at handover.','RENTAL_HANDOVER',true,true)
) AS v(name,code,description,category,evidence_required,report_required)
ON CONFLICT (society_id,code) DO NOTHING;

INSERT INTO home_care_packages (society_id,name,code,category,short_description,description,pricing_type,monthly_price,annual_price,one_time_price,validity_days,renewal_eligible,renewal_months,promotion,terms,status)
SELECT s.id,v.name,v.code,v.category,v.short_description,v.description,v.pricing_type,v.monthly_price,v.annual_price,v.one_time_price,
       v.validity_days,v.renewal_eligible,v.renewal_months,v.promotion::jsonb,v.terms,'DRAFT'
FROM societies s CROSS JOIN (VALUES
 ('Essential Home Care','essential-home-care','HOME_CARE','Regular home inspections and essential local coordination.','One scheduled visit each month, a 15-point photo and video inspection report, post and courier collection, society notice collection, and local society and meter liaison.','MONTHLY_ANNUAL',999.00,9990.00,NULL::numeric,365,true,12,
  '{"title":"Pioneer Launch Offer","details":"Complimentary first inspection and two months free on annual plans.","eligibleResidents":"First 15 eligible Pune homeowners; confirm eligibility manually before applying.","terms":"Offer eligibility and application require administrator verification. No automatic eligibility is applied."}',
  'Annual renewal is subject to administrator approval and package availability.'),
 ('Premium Home Care','premium-home-care','HOME_CARE','More frequent visits with home preparation and priority maintenance coordination.','Two visits per month, scheduled every 15 days; home airing and dust wipe-down; one pre-arrival Ready Home preparation per year; and priority repair and vendor supervision.','MONTHLY_ANNUAL',1899.00,18990.00,NULL::numeric,365,true,12,
  '{"title":"Pioneer Launch Offer","details":"Complimentary first inspection and two months free on annual plans.","eligibleResidents":"First 15 eligible Pune homeowners; confirm eligibility manually before applying.","terms":"Offer eligibility and application require administrator verification. No automatic eligibility is applied."}',
  'Annual renewal is subject to administrator approval and package availability.'),
 ('Rental & Handover Assist','rental-handover-assist','RENTAL_HANDOVER','One-time assistance with listing, rental coordination, and property handover.','Listing photos and targeted digital advertisements, verified agent and viewing coordination, society NOC and tenant onboarding assistance, and a move-in/move-out photo and meter log.','ONE_TIME',NULL,NULL,2999.00,90,false,NULL,NULL,
  'Partner share applies only upon closure and remains subject to separately approved business rules. This is a one-time service, not a monthly subscription.')
) AS v(name,code,category,short_description,description,pricing_type,monthly_price,annual_price,one_time_price,validity_days,renewal_eligible,renewal_months,promotion,terms)
ON CONFLICT (society_id,code) DO NOTHING;

INSERT INTO home_care_package_services (society_id,package_id,service_id,is_included,visit_limit,visit_frequency,evidence_required,report_required,entitlement_notes,display_order)
SELECT p.society_id,p.id,s.id,true,v.visit_limit,v.visit_frequency,s.evidence_required,s.report_required,v.notes,v.display_order
FROM home_care_packages p
JOIN (VALUES
 ('essential-home-care','scheduled-home-safety-inspection',1,'Monthly','One scheduled visit each month.',1),
 ('essential-home-care','photo-video-inspection-report',1,'Monthly','Includes a 15-point photo and video inspection report.',2),
 ('essential-home-care','post-courier-collection',NULL,NULL,NULL,3),
 ('essential-home-care','society-notice-collection',NULL,NULL,NULL,4),
 ('essential-home-care','local-society-liaison',NULL,NULL,NULL,5),
 ('premium-home-care','scheduled-home-safety-inspection',2,'Every 15 days','Two scheduled visits each month.',1),
 ('premium-home-care','photo-video-inspection-report',2,'Every 15 days','Photo and video inspection report for scheduled inspections.',2),
 ('premium-home-care','home-airing-dust-wipe-down',2,'Every 15 days','Included with scheduled visits.',3),
 ('premium-home-care','ready-home-preparation',1,'Once per year','One pre-arrival preparation each year.',4),
 ('premium-home-care','repair-vendor-supervision',NULL,'Priority coordination','Repair/vendor charges may require separate approval.',5),
 ('rental-handover-assist','rental-listing-assistance',1,'One-time','Listing photos and targeted digital advertisements.',1),
 ('rental-handover-assist','verified-agent-viewing-coordination',NULL,NULL,NULL,2),
 ('rental-handover-assist','society-noc-tenant-onboarding',NULL,NULL,NULL,3),
 ('rental-handover-assist','move-condition-report',1,'At handover','Photo condition and meter log at move-in/move-out.',4)
) AS v(package_code,service_code,visit_limit,visit_frequency,notes,display_order) ON v.package_code=p.code
JOIN home_care_services s ON s.society_id=p.society_id AND s.code=v.service_code
ON CONFLICT (package_id,service_id) DO NOTHING;

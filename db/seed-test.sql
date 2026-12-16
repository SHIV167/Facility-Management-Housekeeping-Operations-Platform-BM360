-- BM360 test seed — deterministic fixtures for automated tests.
-- Safe to re-run: removes prior test rows (marked test_ / TEST-) then reinserts.
-- Run: psql "$TEST_DATABASE_URL" -f db/seed-test.sql   (after db/schema.sql + db/migrations.sql)

BEGIN;

-- Clean previous test data
DELETE FROM attendance WHERE staff_name LIKE 'TEST %' OR marked_by LIKE 'test%';
DELETE FROM complaint_updates WHERE complaint_id IN (SELECT id FROM complaints WHERE public_id LIKE 'CMP-T%');
DELETE FROM complaints WHERE public_id LIKE 'CMP-T%';
DELETE FROM qr_codes WHERE title LIKE 'TEST%';
DELETE FROM staff WHERE username LIKE 'test_%' OR employee_id LIKE 'TEST-%';
DELETE FROM itpo_officials WHERE username LIKE 'test_%' OR employee_id LIKE 'TEST-%';
DELETE FROM agencies WHERE name LIKE 'TEST %';
DELETE FROM activity_log WHERE actor LIKE 'test%' OR actor LIKE 'TEST%';
DELETE FROM categories WHERE name LIKE 'TEST%';
DELETE FROM areas WHERE name LIKE 'TEST%';

-- Admins table (created by ops, not schema.sql) + test admin
CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT DEFAULT 'Admin',
  created_at TIMESTAMPTZ DEFAULT now()
);
DELETE FROM admins WHERE username = 'test_admin';
INSERT INTO admins (username, password_hash, role) VALUES
  ('test_admin', '$2b$10$bxIIRz4L5N8FmjT/fkut1.6Yaf9M6oFmkEDNwce7cZR0/56JiBIEu', 'Admin');

-- Zones (idempotent — real zones table)
INSERT INTO zones (name, area, manager, status) VALUES
  ('TEST Zone Alpha', '1000', 'Test Manager', 'Active'),
  ('TEST Zone Beta', '2000', 'Unassigned', 'Inactive'),
  ('TEST Zone Gamma', '3000', 'Test Manager', 'Active')
ON CONFLICT (name) DO NOTHING;

-- Agencies
INSERT INTO agencies (name, contact_person, phone, email, address, services, zones, status, employee_count, joined_date) VALUES
  ('TEST Agency Alpha', 'Test Manager Alpha', '9000000101', 'alpha@test.local', 'Test Addr', '{Housekeeping,Plumbing}', '{TEST Zone Alpha,TEST Zone Gamma}', 'Active', 5, '01 Jan 2026'),
  ('TEST Agency Beta', 'Test Manager Beta', '9000000102', 'beta@test.local', 'Test Addr', '{Electrical}', '{TEST Zone Beta}', 'Active', 2, '01 Jan 2026')
ON CONFLICT DO NOTHING;

-- ITPO officials
INSERT INTO itpo_officials (name, username, employee_id, designation, phone, email, zones, status) VALUES
  ('TEST ITPO One', 'test_itpo1', 'TEST-ITPO-01', 'ITPO Officer', '9000000201', 'itpo1@test.local', '{TEST Zone Alpha}', 'Active'),
  ('TEST ITPO Two', 'test_itpo2', 'TEST-ITPO-02', 'Senior ITPO Officer', '9000000202', 'itpo2@test.local', '{TEST Zone Gamma}', 'Active')
ON CONFLICT DO NOTHING;

-- Staff across every role
INSERT INTO staff (agency_id, name, role, designation, username, phone, email, employee_id, zones, shift, status)
SELECT a.id, v.name, v.role, v.designation, v.username, v.phone, v.email, v.emp_id, v.zones::text[], v.shift, v.status
FROM
(VALUES
  ('TEST Agency Alpha','TEST Admin User','Manager','Agency Manager','test_admin','9000000301','admin@test.local','TEST-ADM-01','{TEST Zone Alpha,TEST Zone Gamma}','General','Active'),
  ('TEST Agency Alpha','TEST Supervisor One','Supervisor','Housekeeping Supervisor','test_sup1','9000000302','sup1@test.local','TEST-SUP-01','{TEST Zone Alpha}','Morning','Active'),
  ('TEST Agency Alpha','TEST Field One','Field Staff','Housekeeping Field Staff','test_field1','9000000303','field1@test.local','TEST-FLD-01','{TEST Zone Alpha,TEST Zone Gamma}','Morning','Active'),
  ('TEST Agency Beta','TEST Supervisor Two','Supervisor','Electrical Supervisor','test_sup2','9000000304','sup2@test.local','TEST-SUP-02','{TEST Zone Beta}','Evening','Active'),
  ('TEST Agency Beta','TEST Field Two','Field Staff','Electrical Field Staff','test_field2','9000000305','field2@test.local','TEST-FLD-02','{TEST Zone Beta}','Evening','Pending')
) AS v(agency,name,role,designation,username,phone,email,emp_id,zones,shift,status)
JOIN agencies a ON a.name = v.agency
WHERE NOT EXISTS (SELECT 1 FROM staff s WHERE s.username = v.username);

-- Complaints in every status
INSERT INTO complaints (public_id, title, complaint_type, status, zone, sub_area, description, service, agency_id, reported_by, reporter_name, reporter_mobile, priority, sla_minutes, photos, created_at, resolved_at, resolved_by) VALUES
  ('CMP-T001','TEST Pending complaint','General','PENDING','TEST Zone Alpha','Block A','TEST pending desc','Housekeeping', (SELECT id FROM agencies WHERE name='TEST Agency Alpha'), 'Agency','TEST Field One','9000000303','HIGH',60,'[]', now() - interval '2 hours', NULL, NULL),
  ('CMP-T002','TEST In-progress complaint','Plumbing','IN_PROGRESS','TEST Zone Gamma','Washroom 2','TEST in-progress desc','Plumbing', (SELECT id FROM agencies WHERE name='TEST Agency Alpha'), 'Citizen','TEST Citizen','9000000999','MEDIUM',120,'[]', now() - interval '1 day', NULL, NULL),
  ('CMP-T003','TEST Resolved complaint','Electrical','RESOLVED','TEST Zone Beta','Panel 4','TEST resolved desc','Electrical', (SELECT id FROM agencies WHERE name='TEST Agency Beta'), 'ITPO Official','TEST ITPO Two','9000000202','LOW',240,'[]', now() - interval '3 days', now() - interval '1 day', 'TEST Admin User'),
  ('CMP-T004','TEST Completed complaint','HVAC','COMPLETED','TEST Zone Alpha','Corridor','TEST completed desc','HVAC', NULL, 'Admin','TEST Admin User','9000000301','MEDIUM',60,'[]', now() - interval '5 days', now() - interval '4 days', 'TEST Admin User');

-- Complaint updates trail
INSERT INTO complaint_updates (complaint_id, action, actor, role, details)
SELECT id, 'CREATED', 'TEST Field One', 'Agency', 'Test complaint registered'
FROM complaints WHERE public_id = 'CMP-T001';

-- Attendance (today + yesterday)
INSERT INTO attendance (staff_id, staff_name, zone, marked_at, gps_lat, gps_lng, marked_by, mobile, agency, accuracy, remarks) VALUES
  ((SELECT id FROM staff WHERE username='test_field1'), 'TEST Field One','TEST Zone Alpha', now() - interval '1 hour', 28.6123, 77.2295, 'self','9000000303','TEST Agency Alpha','5','TEST morning shift'),
  ((SELECT id FROM staff WHERE username='test_sup1'), 'TEST Supervisor One','TEST Zone Alpha', now() - interval '30 minutes', 28.6130, 77.2300, 'self','9000000302','TEST Agency Alpha','4','TEST supervisor mark'),
  ((SELECT id FROM staff WHERE username='test_field1'), 'TEST Field One','TEST Zone Gamma', now() - interval '1 day', 28.6140, 77.2310, 'manager','9000000301','TEST Agency Alpha','6','TEST yesterday');

-- QR codes
INSERT INTO qr_codes (title, type, zone, url, agency_id, agency_name, status) VALUES
  ('TEST QR Alpha','complaint','TEST Zone Alpha',NULL,(SELECT id FROM agencies WHERE name='TEST Agency Alpha'),'TEST Agency Alpha','Active'),
  ('TEST QR Custom','custom',NULL,'https://example.com/custom',NULL,'','Active');

-- Categories & areas
INSERT INTO categories (name, description, status) VALUES
  ('TEST Category Plumbing','Test plumbing issues','Active'),
  ('TEST Category Electrical','Test electrical issues','Active')
ON CONFLICT (name) DO NOTHING;

INSERT INTO areas (name, zone, type, status) VALUES
  ('TEST Area Lobby','TEST Zone Alpha','Common','Active'),
  ('TEST Area Parking','TEST Zone Beta','Parking','Active');

-- Activity log entries
INSERT INTO activity_log (actor, role, action, entity_type, entity_id, details) VALUES
  ('test_admin','Admin','Complaint Registered','complaint','CMP-T001','TEST seed entry'),
  ('test_sup1','Supervisor','Attendance Marked','attendance','1','TEST seed entry');

COMMIT;

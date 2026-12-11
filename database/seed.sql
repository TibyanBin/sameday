-- =====================================================================
-- SameDay - CPSC 471 Group 1
-- seed.sql : sample data for development and testing.
--
-- Run order:  schema.sql  ->  triggers.sql  ->  procedures.sql  ->  seed.sql
-- Run it right after schema.sql (it assumes empty tables).
--
-- Source: the sample data in Progress Report 3, adapted to the current
-- schema.sql and triggers.sql:
--   * Real bcrypt hashes replace the report's placeholder hashes.
--   * VerifiedOn is now ReviewedOn, and the rejected technician (11) now
--     records the admin who reviewed them (required by the schema).
--   * Requests are inserted as 'Open' and then moved through their life
--     cycle (claim -> status updates -> payment/review, or cancel), because
--     the triggers only allow jobs on Open requests, status updates on
--     Claimed requests, and payments/reviews on Completed requests.
--   * INTERVENES now records FromTechID/ToTechID for the reassignment.
--   * The report's example UPDATE/DELETE statements are not included.
--
-- ---------------------------------------------------------------------
-- DEMO LOGINS: every account uses the password  SameDay123
--   Admins:       priya.sharma@sameday.ca      daniel.okafor@sameday.ca
--   Customers:    emily.chen@gmail.com         marcus.brown@outlook.com
--                 aisha.rahman@gmail.com       liam.tremblay@yahoo.ca
--   Technicians:  jordan@leeconnect.ca         (verified, available)
--                 sofia.martinez@telus.com     (verified, available)
--                 ethan@nguyennetworks.ca      (verified, off shift)
--                 hannah.kim@rogers.com        (pending approval)
--                 omar.haddad@gmail.com        (rejected)
-- ---------------------------------------------------------------------
--
-- Users 1-2 are admins, 3-6 are customers, 7-11 are technicians.
--   7  Jordan Lee      independent, verified
--   8  Sofia Martinez  carrier,     verified
--   9  Ethan Nguyen    independent, verified, not available
--  10  Hannah Kim      carrier,     pending
--  11  Omar Haddad     independent, rejected
-- Requests 1-3 completed, 4-5 claimed, 6 cancelled, 7 open.
-- =====================================================================

USE SameDay;

-- ---------------------------------------------------------------------
-- Zones
-- ---------------------------------------------------------------------
-- Every Calgary forward sortation area (first 3 characters of the postal code)
INSERT INTO ZONE (ZoneCode, Region, Province) VALUES
('T1Y', 'NE Calgary - Rundle / Whitehorn / Monterey Park',    'AB'),
('T2A', 'E Calgary - Marlborough / Penbrooke Meadows',        'AB'),
('T2B', 'SE Calgary - Forest Lawn / Dover / Erin Woods',      'AB'),
('T2C', 'SE Calgary - Ogden / Lynnwood Ridge / Great Plains', 'AB'),
('T2E', 'NE Calgary - Bridgeland / Greenview / Airport',      'AB'),
('T2G', 'SE Calgary - Inglewood / Chinatown / Victoria Park', 'AB'),
('T2H', 'SE Calgary - Highfield / Burns Industrial',          'AB'),
('T2J', 'SE Calgary - Lake Bonavista / Willow Park / Acadia', 'AB'),
('T2K', 'NE Calgary - Thorncliffe / Tuxedo Park',             'AB'),
('T2L', 'NW Calgary - Brentwood / Collingwood / Nose Hill',   'AB'),
('T2M', 'NW Calgary - Mount Pleasant / Capitol Hill',         'AB'),
('T2N', 'NW Calgary - University / Banff Trail',              'AB'),
('T2P', 'Calgary Downtown',                                   'AB'),
('T2R', 'SW Calgary - Beltline / Connaught',                  'AB'),
('T2S', 'SW Calgary - Mission / Elbow Park / Britannia',      'AB'),
('T2T', 'SW Calgary - Altadore / Bankview / Richmond',        'AB'),
('T2V', 'SW Calgary - Oakridge / Haysboro / Kingsland',       'AB'),
('T2W', 'SW Calgary - Braeside / Cedarbrae / Woodbine',       'AB'),
('T2X', 'SE Calgary - Midnapore / Sundance',                  'AB'),
('T2Y', 'SW Calgary - Millrise / Somerset / Evergreen',       'AB'),
('T2Z', 'SE Calgary - McKenzie Lake / Copperfield',           'AB'),
('T3A', 'NW Calgary - Dalhousie / Edgemont',                  'AB'),
('T3B', 'NW Calgary - Bowness / Montgomery / Silver Springs', 'AB'),
('T3C', 'SW Calgary - Rosscarrock / Westgate / Shaganappi',   'AB'),
('T3E', 'SW Calgary - Lakeview / Glendale / Killarney',       'AB'),
('T3G', 'NW Calgary - Arbour Lake / Citadel / Rocky Ridge',   'AB'),
('T3H', 'SW Calgary - Signal Hill / Discovery Ridge',         'AB'),
('T3J', 'NE Calgary - Taradale / Falconridge / Saddle Ridge', 'AB'),
('T3K', 'N Calgary - Panorama Hills / Coventry Hills',        'AB'),
('T3L', 'NW Calgary - Tuscany / Scenic Acres',                'AB'),
('T3M', 'SE Calgary - Cranston / Auburn Bay / Mahogany',      'AB'),
('T3N', 'NE Calgary',                                         'AB'),
('T3P', 'NW Calgary - Symons Valley',                         'AB'),
('T3R', 'NW Calgary',                                         'AB'),
('T3S', 'SE Calgary',                                         'AB');

-- ---------------------------------------------------------------------
-- Users (password for all: SameDay123)
-- ---------------------------------------------------------------------
SET @demo_hash = '$2b$10$vZL3Ls/GDKFoEgEfhJe.D.CIOv8FXDfJaxB6fz/6Is1/nJ5jBH4j2';

INSERT INTO USER (UserID, FirstName, LastName, Email, PasswordHash, DateJoined) VALUES
(1,  'Priya',  'Sharma',   'priya.sharma@sameday.ca',  @demo_hash, '2026-09-01'),
(2,  'Daniel', 'Okafor',   'daniel.okafor@sameday.ca', @demo_hash, '2026-09-01'),
(3,  'Emily',  'Chen',     'emily.chen@gmail.com',     @demo_hash, '2026-10-28'),
(4,  'Marcus', 'Brown',    'marcus.brown@outlook.com', @demo_hash, '2026-10-15'),
(5,  'Aisha',  'Rahman',   'aisha.rahman@gmail.com',   @demo_hash, '2026-11-10'),
(6,  'Liam',   'Tremblay', 'liam.tremblay@yahoo.ca',   @demo_hash, '2026-11-12'),
(7,  'Jordan', 'Lee',      'jordan@leeconnect.ca',     @demo_hash, '2026-09-25'),
(8,  'Sofia',  'Martinez', 'sofia.martinez@telus.com', @demo_hash, '2026-09-27'),
(9,  'Ethan',  'Nguyen',   'ethan@nguyennetworks.ca',  @demo_hash, '2026-10-02'),
(10, 'Hannah', 'Kim',      'hannah.kim@rogers.com',    @demo_hash, '2026-11-13'),
(11, 'Omar',   'Haddad',   'omar.haddad@gmail.com',    @demo_hash, '2026-11-01');

INSERT INTO USER_PHONE (UserID, Phone) VALUES
(1,  '403-555-0101'),
(2,  '403-555-0102'),
(3,  '403-555-0133'),
(3,  '587-555-0134'),
(4,  '403-555-0144'),
(5,  '825-555-0155'),
(6,  '403-555-0166'),
(7,  '403-555-0177'),
(8,  '403-555-0188'),
(8,  '403-555-0189'),
(9,  '587-555-0199'),
(10, '403-555-0110'),
(11, '825-555-0111');

-- ---------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------
INSERT INTO CUSTOMER (UserID, PreferredContact) VALUES
(3, 'SMS'),
(4, 'Email'),
(5, 'Phone'),
(6, 'SMS');

INSERT INTO ADMINISTRATOR (UserID, AccessLevel) VALUES
(1, 3),
(2, 1);

INSERT INTO TECHNICIAN (UserID, VerificationStatus, IsAvailable, YearsExperience,
                        AdminID, ReviewedOn, RejectionNote, CurrentZone, LocationUpdatedAt) VALUES
(7,  'Verified', TRUE,  8,  1,    '2026-09-28', NULL, 'T2N', '2026-11-15 10:20:00'),  -- on the way to job 5
(8,  'Verified', TRUE,  5,  1,    '2026-09-30', NULL, 'T2P', '2026-11-15 19:45:00'),
(9,  'Verified', FALSE, 12, 2,    '2026-10-05', NULL, NULL,  NULL),                   -- off shift
(10, 'Pending',  FALSE, 2,  NULL, NULL,         NULL, NULL,  NULL),
(11, 'Rejected', FALSE, 0,  2,    '2026-11-03',
     'No certification provided for Wi-Fi configuration. Please upload proof of certification and reapply.',
     NULL, NULL);

INSERT INTO INDEPENDENT (UserID, BusinessName, HourlyRate) VALUES
(7,  'Lee Connect Solutions', 65.00),
(9,  'Nguyen Networks',       70.00),
(11, 'Haddad Home Tech',      45.00);

INSERT INTO CARRIER_TECH (UserID, CarrierName, EmployeeNo) VALUES
(8,  'Telus',  'TEL-48213'),
(10, 'Rogers', 'ROG-77105');

-- ---------------------------------------------------------------------
-- Customer addresses
-- ---------------------------------------------------------------------
INSERT INTO ADDRESS (CustomerID, AddressNo, Street, Unit, City, Province, PostalCode, ZoneCode) VALUES
(3, 1, '2215 Uxbridge Dr NW',  NULL,   'Calgary', 'AB', 'T2N 3Z6', 'T2N'),
(3, 2, '5904 Dalcastle Dr NW', NULL,   'Calgary', 'AB', 'T3A 2B4', 'T3A'),
(4, 1, '801 7 Ave SW',         '1204', 'Calgary', 'AB', 'T2P 3P7', 'T2P'),
(5, 1, '3420 Brisebois Dr NW', NULL,   'Calgary', 'AB', 'T2N 4E1', 'T2N'),
(6, 1, '55 Dalhousie Way NW',  NULL,   'Calgary', 'AB', 'T3A 1L2', 'T3A'),
(6, 2, '600 6 Ave SW',         '310',  'Calgary', 'AB', 'T2P 0S5', 'T2P'),   -- office
(6, 3, '128 Edgeview Rd NW',   NULL,   'Calgary', 'AB', 'T3A 4V8', 'T3A');

-- ---------------------------------------------------------------------
-- Categories, skills, and which skills each category requires
-- ---------------------------------------------------------------------
INSERT INTO CATEGORY (CategoryID, Name, Description, TypicalSide) VALUES
(1, 'Wi-Fi coverage issue', 'Weak or no Wi-Fi signal in parts of the home',            'Customer'),
(2, 'Modem / router issue', 'Modem or router not powering on, rebooting or dropping',  'Customer'),
(3, 'In-home wiring issue', 'Damaged or missing coax / ethernet wiring inside the home','Customer'),
(4, 'Fibre drop issue',     'Damaged fibre line between the street and the home',      'Provider'),
(5, 'Copper line fault',    'Disconnected, damaged or stolen copper phone line',       'Provider');

INSERT INTO SKILL (SkillID, SkillName, Description) VALUES
(1, 'Wi-Fi configuration', 'Router placement, mesh setup, channel and band tuning'),
(2, 'Modem / router setup', 'Installing, provisioning and troubleshooting modems and routers'),
(3, 'Coaxial cabling',      'Running, terminating and testing coax cable'),
(4, 'Fibre splicing',       'Fusion splicing and testing of fibre drops'),
(5, 'Copper line testing',  'Locating and repairing faults on copper phone lines'),
(6, 'Structured wiring',    'In-home ethernet runs, patch panels and wall jacks');

INSERT INTO REQUIRES (CategoryID, SkillID) VALUES
(1, 1),
(2, 2),
(3, 3),
(3, 6),   -- in-home wiring needs two skills
(4, 4),
(5, 5);

-- ---------------------------------------------------------------------
-- Technician skills and service zones
-- ---------------------------------------------------------------------
INSERT INTO HAS_SKILL (TechnicianID, SkillID, CertifiedOn) VALUES
(7,  1, '2021-03-15'),
(7,  2, '2020-06-01'),
(7,  3, '2019-09-10'),
(7,  6, '2022-01-20'),
(8,  2, '2022-04-11'),
(8,  4, '2023-02-08'),
(8,  5, '2021-11-30'),
(9,  1, '2016-05-22'),
(9,  2, '2015-08-14'),
(9,  3, '2015-08-14'),
(9,  6, '2018-10-03'),
(10, 4, '2025-06-17'),
(11, 1, NULL);            -- not certified

INSERT INTO SERVES (TechnicianID, ZoneCode) VALUES
(7,  'T2N'),
(7,  'T3A'),
(8,  'T2N'),
(8,  'T2P'),
(9,  'T2P'),
(10, 'T3A'),
(11, 'T2N');

-- ---------------------------------------------------------------------
-- Service requests: all start Open, then move through their life cycle
-- below so every trigger is respected.
-- ---------------------------------------------------------------------
INSERT INTO SERVICE_REQUEST (RequestID, Status, CreatedAt, Description, PreferredTime,
                             Priority, CustomerID, AddressNo, CategoryID) VALUES
(1, 'Open', '2026-10-20 12:58:00', 'Modem keeps rebooting every few minutes',            '2026-10-20 14:00:00', 'Medium', 4, 1, 2),
(2, 'Open', '2026-11-02 09:15:00', 'No Wi-Fi in the basement office',                    '2026-11-02 10:00:00', 'Medium', 3, 1, 1),
(3, 'Open', '2026-11-05 10:40:00', 'Internet down, fibre box outside looks damaged',     '2026-11-05 12:00:00', 'High',   4, 1, 4),
(4, 'Open', '2026-11-14 15:30:00', 'Office router lost connection, whole team offline',  '2026-11-14 17:00:00', 'High',   6, 2, 2),
(5, 'Open', '2026-11-15 09:50:00', 'Router lights are blinking orange',                  '2026-11-15 11:00:00', 'Medium', 5, 1, 2),
(6, 'Open', '2026-11-15 11:20:00', 'Wi-Fi drops upstairs (duplicate request)',           '2026-11-16 18:00:00', 'Low',    3, 2, 1),
(7, 'Open', '2026-11-15 18:05:00', 'Need ethernet run to the home office',               '2026-11-16 09:00:00', 'Medium', 6, 1, 3);

INSERT INTO REQUEST_PHOTO (RequestID, Photo) VALUES
(3, 'uploads/requests/3/fibre_box_front.jpg'),
(3, 'uploads/requests/3/fibre_box_cable.jpg'),
(4, 'uploads/requests/4/router_lights.jpg'),
(7, 'uploads/requests/7/office_wall.jpg');

-- Technicians who matched each request (zone + all required skills + verified)
INSERT INTO NOTIFIED (RequestID, TechnicianID, NotifiedAt) VALUES
(1, 8, '2026-10-20 12:58:05'),
(1, 9, '2026-10-20 12:58:05'),
(2, 7, '2026-11-02 09:15:04'),
(3, 8, '2026-11-05 10:40:03'),
(4, 8, '2026-11-14 15:30:02'),
(4, 9, '2026-11-14 15:30:02'),
(5, 7, '2026-11-15 09:50:03'),
(5, 8, '2026-11-15 09:50:03'),
(6, 7, '2026-11-15 11:20:04'),
(7, 7, '2026-11-15 18:05:02');

-- ---------------------------------------------------------------------
-- Claims: inserting a JOB marks its request Claimed (trg_job_after_insert).
-- Job 4 is first claimed by Sofia (8); an admin reassigns it below.
-- ---------------------------------------------------------------------
INSERT INTO JOB (JobID, AcceptedAt, FaultSide, Price, RequestID, TechnicianID) VALUES
(1, '2026-10-20 13:05:00', 'Customer', 60.00,  1, 9),
(2, '2026-11-02 09:22:00', 'Customer', 85.00,  2, 7),
(3, '2026-11-05 10:48:00', 'Provider', 120.00, 3, 8),
(4, '2026-11-14 15:40:00', NULL,       NULL,   4, 8),
(5, '2026-11-15 10:02:00', NULL,       NULL,   5, 7);

-- Admin Priya (1) reassigns request 4 from Sofia (8) to Ethan (9)
UPDATE JOB SET TechnicianID = 9 WHERE JobID = 4;

INSERT INTO INTERVENES (AdminID, RequestID, ActionType, ActionTime, FromTechID, ToTechID) VALUES
(1, 4, 'Reassign', '2026-11-14 16:10:00', 8, 9);

-- ---------------------------------------------------------------------
-- Status updates: a 'Completed' update marks the request Completed
-- (trg_status_after_insert).
-- ---------------------------------------------------------------------
INSERT INTO STATUS_UPDATE (JobID, UpdateNo, UpdateStatus, UpdatedAt, Note) VALUES
(1, 1, 'En route',    '2026-10-20 13:30:00', NULL),
(1, 2, 'In progress', '2026-10-20 13:55:00', 'Checking modem and power supply'),
(1, 3, 'Completed',   '2026-10-20 14:40:00', 'Replaced faulty modem power adapter'),
(2, 1, 'En route',    '2026-11-02 09:40:00', NULL),
(2, 2, 'In progress', '2026-11-02 10:05:00', 'Measuring signal strength in basement'),
(2, 3, 'Completed',   '2026-11-02 10:50:00', 'Installed a mesh node in the basement'),
(3, 1, 'En route',    '2026-11-05 11:10:00', NULL),
(3, 2, 'In progress', '2026-11-05 11:45:00', 'Fibre drop cut at the pedestal'),
(3, 3, 'Completed',   '2026-11-05 13:20:00', 'Re-spliced the fibre drop, service restored'),
(4, 1, 'En route',    '2026-11-14 16:30:00', 'Reassigned to Ethan, heading over'),
(4, 2, 'In progress', '2026-11-14 16:55:00', 'Resetting and reprovisioning office router'),
(5, 1, 'En route',    '2026-11-15 10:20:00', NULL);

-- ---------------------------------------------------------------------
-- Payments and reviews (only allowed once the request is Completed)
-- ---------------------------------------------------------------------
INSERT INTO PAYMENT (PaymentID, Amount, Method, PaidAt, JobID) VALUES
(1, 60.00,  'Cash',        '2026-10-20 14:45:00', 1),
(2, 85.00,  'Credit card', '2026-11-02 10:55:00', 2),
(3, 120.00, 'E-transfer',  '2026-11-05 13:30:00', 3);

INSERT INTO REVIEW (ReviewID, Rating, Comment, ReviewDate, JobID) VALUES
(1, 3, 'Fixed the modem but arrived a bit late.',          '2026-10-20', 1),
(2, 5, 'Super fast and explained everything. Great work!', '2026-11-02', 2),
(3, 4, 'Internet back the same day. Very professional.',   '2026-11-05', 3);

-- ---------------------------------------------------------------------
-- Admin Daniel (2) cancels request 6 (a duplicate)
-- ---------------------------------------------------------------------
UPDATE SERVICE_REQUEST SET Status = 'Cancelled' WHERE RequestID = 6;

INSERT INTO INTERVENES (AdminID, RequestID, ActionType, ActionTime) VALUES
(2, 6, 'Cancel', '2026-11-15 12:00:00');


-- ---------------------------------------------------------------------
-- An open request for Emily, so the demo has an active request
-- ---------------------------------------------------------------------
INSERT INTO SERVICE_REQUEST (CreatedAt, Description, PreferredTime, Priority, CustomerID, AddressNo, CategoryID)
VALUES ('2026-11-16 08:30:00', 'Wi-Fi keeps dropping in the bedroom', '2026-11-16 14:00:00', 'Medium', 3, 1, 1);

-- Jordan matches the zone and skill, so he is notified
INSERT INTO NOTIFIED (RequestID, TechnicianID, NotifiedAt)
VALUES (LAST_INSERT_ID(), 7, '2026-11-16 08:30:05');
-- SameDay - procedures.sql 

USE SameDay;

DELIMITER $$

-- ===================== CUSTOMER =====================


-- ===================== TECHNICIAN =====================

-- Open requests a technician can take: the request's zone is one they serve
-- (or their current zone), and they have every skill the category requires.
-- Returns nothing if the technician isn't verified or isn't available.
DROP PROCEDURE IF EXISTS sp_GetJobFeed $$
CREATE PROCEDURE sp_GetJobFeed(IN p_TechnicianID INT)
BEGIN
    SELECT sr.RequestID, sr.CreatedAt, sr.Description, sr.PreferredTime, sr.Priority,
           c.Name AS Category, c.TypicalSide, a.City, a.ZoneCode
    FROM SERVICE_REQUEST sr
    JOIN CATEGORY c   ON c.CategoryID = sr.CategoryID
    JOIN ADDRESS a    ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
    JOIN TECHNICIAN t ON t.UserID = p_TechnicianID
    WHERE sr.Status = 'Open'
      AND t.VerificationStatus = 'Verified'
      AND t.IsAvailable = TRUE
      AND (a.ZoneCode = t.CurrentZone
           OR a.ZoneCode IN (SELECT ZoneCode FROM SERVES WHERE TechnicianID = p_TechnicianID))
      AND NOT EXISTS (
          SELECT 1 FROM REQUIRES r
          WHERE r.CategoryID = sr.CategoryID
            AND r.SkillID NOT IN (SELECT SkillID FROM HAS_SKILL WHERE TechnicianID = p_TechnicianID)
      )
    ORDER BY FIELD(sr.Priority, 'High', 'Medium', 'Low'), sr.CreatedAt;
END $$

-- Claim an open request. The request row is locked so two technicians
-- can't claim it at the same time; the first one wins.
DROP PROCEDURE IF EXISTS sp_ClaimJob $$
CREATE PROCEDURE sp_ClaimJob(IN p_TechnicianID INT, IN p_RequestID INT)
BEGIN
    DECLARE v_Status VARCHAR(20);

    DECLARE EXIT HANDLER FOR 1062
    BEGIN
        ROLLBACK;
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This request has already been claimed.';
    END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT Status INTO v_Status FROM SERVICE_REQUEST WHERE RequestID = p_RequestID FOR UPDATE;

    IF v_Status IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Request not found.';
    END IF;
    IF v_Status <> 'Open' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This request has already been claimed.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM TECHNICIAN WHERE UserID = p_TechnicianID AND VerificationStatus = 'Verified') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only verified technicians can take jobs.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM TECHNICIAN WHERE UserID = p_TechnicianID AND IsAvailable = TRUE) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You must be on shift to claim a job.';
    END IF;
    IF NOT EXISTS (
        SELECT 1
        FROM SERVICE_REQUEST sr
        JOIN ADDRESS a    ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
        JOIN TECHNICIAN t ON t.UserID = p_TechnicianID
        WHERE sr.RequestID = p_RequestID
          AND (a.ZoneCode = t.CurrentZone
               OR a.ZoneCode IN (SELECT ZoneCode FROM SERVES WHERE TechnicianID = p_TechnicianID))
          AND NOT EXISTS (
              SELECT 1 FROM REQUIRES r
              WHERE r.CategoryID = sr.CategoryID
                AND r.SkillID NOT IN (SELECT SkillID FROM HAS_SKILL WHERE TechnicianID = p_TechnicianID)
          )
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This request is outside your zones or needs skills you don''t have.';
    END IF;

    -- trg_job_after_insert marks the request Claimed
    INSERT INTO JOB (RequestID, TechnicianID) VALUES (p_RequestID, p_TechnicianID);

    COMMIT;

    SELECT LAST_INSERT_ID() AS JobID;
END $$

-- A technician's jobs with the request status and the latest status update.
-- Active (Claimed) jobs first, newest first.
DROP PROCEDURE IF EXISTS sp_GetMyJobs $$
CREATE PROCEDURE sp_GetMyJobs(IN p_TechnicianID INT)
BEGIN
    SELECT j.JobID, j.RequestID, j.AcceptedAt, j.FaultSide,
           sr.Status, sr.Priority, sr.PreferredTime, c.Name AS Category,
           u.FirstName AS CustomerName, a.City, a.ZoneCode,
           (SELECT su.UpdateStatus FROM STATUS_UPDATE su
             WHERE su.JobID = j.JobID
             ORDER BY su.UpdateNo DESC LIMIT 1) AS LatestUpdate
    FROM JOB j
    JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
    JOIN CATEGORY c         ON c.CategoryID = sr.CategoryID
    JOIN ADDRESS a          ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
    JOIN USER u             ON u.UserID = sr.CustomerID
    WHERE j.TechnicianID = p_TechnicianID
    ORDER BY sr.Status = 'Claimed' DESC, j.AcceptedAt DESC;
END $$

-- One job for the technician who has it. Returns three result sets:
-- the job with its request, customer and address; the status updates; the photos.
DROP PROCEDURE IF EXISTS sp_GetJobDetail $$
CREATE PROCEDURE sp_GetJobDetail(IN p_TechnicianID INT, IN p_JobID INT)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM JOB WHERE JobID = p_JobID AND TechnicianID = p_TechnicianID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Job not found.';
    END IF;

    SELECT j.JobID, j.AcceptedAt, j.FaultSide,
           sr.RequestID, sr.Status, sr.CreatedAt, sr.Description, sr.PreferredTime, sr.Priority,
           c.Name AS Category, c.TypicalSide,
           u.FirstName, u.LastName, u.Email,
           (SELECT GROUP_CONCAT(Phone SEPARATOR ', ') FROM USER_PHONE WHERE UserID = u.UserID) AS Phones,
           a.Street, a.Unit, a.City, a.Province, a.PostalCode
    FROM JOB j
    JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
    JOIN CATEGORY c         ON c.CategoryID = sr.CategoryID
    JOIN ADDRESS a          ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
    JOIN USER u             ON u.UserID = sr.CustomerID
    WHERE j.JobID = p_JobID;

    SELECT UpdateNo, UpdateStatus, UpdatedAt, Note
    FROM STATUS_UPDATE
    WHERE JobID = p_JobID
    ORDER BY UpdateNo;

    SELECT p.Photo
    FROM REQUEST_PHOTO p
    JOIN JOB j ON j.RequestID = p.RequestID
    WHERE j.JobID = p_JobID;
END $$

-- Post the next status update on one of my jobs. Updates can't go backwards
-- (e.g. En route after In progress), but In progress can be posted more than once.
DROP PROCEDURE IF EXISTS sp_AddStatusUpdate $$
CREATE PROCEDURE sp_AddStatusUpdate(IN p_TechnicianID INT, IN p_JobID INT,
                                    IN p_Status VARCHAR(15), IN p_Note VARCHAR(255))
BEGIN
    DECLARE v_JobID INT;
    DECLARE v_Latest VARCHAR(15);
    DECLARE v_NextNo INT;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- lock the job so two updates can't get the same number
    SELECT JobID INTO v_JobID FROM JOB
     WHERE JobID = p_JobID AND TechnicianID = p_TechnicianID FOR UPDATE;

    IF v_JobID IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Job not found.';
    END IF;
    IF p_Status NOT IN ('En route', 'In progress', 'Completed') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Status must be En route, In progress or Completed.';
    END IF;

    SELECT UpdateStatus INTO v_Latest FROM STATUS_UPDATE
     WHERE JobID = p_JobID ORDER BY UpdateNo DESC LIMIT 1;

    IF (SELECT sr.Status FROM SERVICE_REQUEST sr JOIN JOB j ON j.RequestID = sr.RequestID
         WHERE j.JobID = p_JobID) <> 'Claimed' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This job is no longer active.';
    END IF;
    IF p_Status = 'En route' AND v_Latest = 'En route' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You are already marked En route.';
    END IF;
    IF FIELD(p_Status, 'En route', 'In progress', 'Completed')
       < FIELD(v_Latest, 'En route', 'In progress', 'Completed') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Status updates can''t go backwards.';
    END IF;
    IF p_Status = 'Completed' AND (SELECT FaultSide FROM JOB WHERE JobID = p_JobID) IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Record the fault side before completing the job.';
    END IF;

    SELECT COALESCE(MAX(UpdateNo), 0) + 1 INTO v_NextNo FROM STATUS_UPDATE WHERE JobID = p_JobID;

    -- trg_status_after_insert completes the request on 'Completed'
    INSERT INTO STATUS_UPDATE (JobID, UpdateNo, UpdateStatus, Note)
    VALUES (p_JobID, v_NextNo, p_Status, NULLIF(TRIM(p_Note), ''));

    COMMIT;

    SELECT v_NextNo AS UpdateNo;
END $$

-- Record whether the fault was on the customer's or the provider's side.
-- Can be changed while the job is active.
DROP PROCEDURE IF EXISTS sp_SetFaultSide $$
CREATE PROCEDURE sp_SetFaultSide(IN p_TechnicianID INT, IN p_JobID INT, IN p_FaultSide VARCHAR(10))
BEGIN
    IF NOT EXISTS (SELECT 1 FROM JOB WHERE JobID = p_JobID AND TechnicianID = p_TechnicianID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Job not found.';
    END IF;
    IF p_FaultSide IS NULL OR p_FaultSide NOT IN ('Customer', 'Provider') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fault side must be Customer or Provider.';
    END IF;
    IF (SELECT sr.Status FROM SERVICE_REQUEST sr JOIN JOB j ON j.RequestID = sr.RequestID
         WHERE j.JobID = p_JobID) <> 'Claimed' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This job is no longer active.';
    END IF;

    UPDATE JOB SET FaultSide = p_FaultSide WHERE JobID = p_JobID;
END $$

-- A technician's profile. Returns five result sets:
-- details (with average rating), skills, zones served, reviews, phones.
DROP PROCEDURE IF EXISTS sp_GetTechProfile $$
CREATE PROCEDURE sp_GetTechProfile(IN p_TechnicianID INT)
BEGIN
    SELECT u.FirstName, u.LastName, u.Email, u.DateJoined,
           t.VerificationStatus, t.IsAvailable, t.YearsExperience, t.ReviewedOn,
           t.RejectionNote, t.CurrentZone, t.LocationUpdatedAt,
           i.BusinessName, i.HourlyRate, ct.CarrierName, ct.EmployeeNo,
           (SELECT ROUND(AVG(r.Rating), 1) FROM REVIEW r
              JOIN JOB j ON j.JobID = r.JobID
             WHERE j.TechnicianID = p_TechnicianID) AS AvgRating
    FROM TECHNICIAN t
    JOIN USER u              ON u.UserID = t.UserID
    LEFT JOIN INDEPENDENT i  ON i.UserID = t.UserID
    LEFT JOIN CARRIER_TECH ct ON ct.UserID = t.UserID
    WHERE t.UserID = p_TechnicianID;

    SELECT s.SkillID, s.SkillName, hs.CertifiedOn
    FROM HAS_SKILL hs
    JOIN SKILL s ON s.SkillID = hs.SkillID
    WHERE hs.TechnicianID = p_TechnicianID
    ORDER BY s.SkillName;

    SELECT z.ZoneCode, z.Region
    FROM SERVES sv
    JOIN ZONE z ON z.ZoneCode = sv.ZoneCode
    WHERE sv.TechnicianID = p_TechnicianID
    ORDER BY z.ZoneCode;

    SELECT r.ReviewID, r.Rating, r.Comment, r.ReviewDate, c.Name AS Category
    FROM REVIEW r
    JOIN JOB j              ON j.JobID = r.JobID
    JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
    JOIN CATEGORY c         ON c.CategoryID = sr.CategoryID
    WHERE j.TechnicianID = p_TechnicianID
    ORDER BY r.ReviewDate DESC;

    SELECT Phone FROM USER_PHONE WHERE UserID = p_TechnicianID ORDER BY Phone;
END $$

-- Go on or off shift and set the zone the technician is in right now.
-- Only verified technicians can go on shift.
DROP PROCEDURE IF EXISTS sp_SetAvailability $$
CREATE PROCEDURE sp_SetAvailability(IN p_TechnicianID INT, IN p_IsAvailable BOOLEAN, IN p_CurrentZone CHAR(3))
BEGIN
    IF p_IsAvailable AND NOT EXISTS (
        SELECT 1 FROM TECHNICIAN WHERE UserID = p_TechnicianID AND VerificationStatus = 'Verified'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only verified technicians can go on shift.';
    END IF;
    IF p_CurrentZone IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ZONE WHERE ZoneCode = p_CurrentZone) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unknown zone.';
    END IF;

    UPDATE TECHNICIAN
       SET IsAvailable = p_IsAvailable,
           LocationUpdatedAt = IF(p_CurrentZone <=> CurrentZone, LocationUpdatedAt, NOW()),
           CurrentZone = p_CurrentZone
     WHERE UserID = p_TechnicianID;
END $$

-- Update name, phones, experience and (for independents) business name and rate.
-- p_Phones is a JSON array of strings, e.g. '["403-555-0101", "587-555-0102"]'.
-- Carrier name and employee number can't be changed here.
DROP PROCEDURE IF EXISTS sp_UpdateTechDetails $$
CREATE PROCEDURE sp_UpdateTechDetails(IN p_TechnicianID INT, IN p_FirstName VARCHAR(50), IN p_LastName VARCHAR(50),
                                      IN p_YearsExperience INT, IN p_BusinessName VARCHAR(100),
                                      IN p_HourlyRate DECIMAL(6,2), IN p_Phones JSON)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF TRIM(COALESCE(p_FirstName, '')) = '' OR TRIM(COALESCE(p_LastName, '')) = '' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'First and last name are required.';
    END IF;
    IF p_YearsExperience IS NULL OR p_YearsExperience < 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Years of experience can''t be negative.';
    END IF;
    IF EXISTS (SELECT 1 FROM INDEPENDENT WHERE UserID = p_TechnicianID)
       AND (TRIM(COALESCE(p_BusinessName, '')) = '' OR COALESCE(p_HourlyRate, 0) <= 0) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Business name and an hourly rate above 0 are required.';
    END IF;

    START TRANSACTION;

    UPDATE USER SET FirstName = TRIM(p_FirstName), LastName = TRIM(p_LastName)
     WHERE UserID = p_TechnicianID;
    UPDATE TECHNICIAN SET YearsExperience = p_YearsExperience
     WHERE UserID = p_TechnicianID;
    UPDATE INDEPENDENT SET BusinessName = TRIM(p_BusinessName), HourlyRate = p_HourlyRate
     WHERE UserID = p_TechnicianID;

    DELETE FROM USER_PHONE WHERE UserID = p_TechnicianID;
    INSERT INTO USER_PHONE (UserID, Phone)
    SELECT DISTINCT p_TechnicianID, TRIM(jt.Phone)
    FROM JSON_TABLE(p_Phones, '$[*]' COLUMNS (Phone VARCHAR(20) PATH '$')) jt
    WHERE TRIM(COALESCE(jt.Phone, '')) <> '';

    IF NOT EXISTS (SELECT 1 FROM USER_PHONE WHERE UserID = p_TechnicianID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'At least one phone number is required.';
    END IF;

    COMMIT;
END $$

-- Replace a technician's skills.
-- p_Skills is a JSON array, e.g. '[{"skillId": 1, "certifiedOn": "2021-03-15"}, {"skillId": 2}]'.
DROP PROCEDURE IF EXISTS sp_SetTechSkills $$
CREATE PROCEDURE sp_SetTechSkills(IN p_TechnicianID INT, IN p_Skills JSON)
BEGIN
    DECLARE EXIT HANDLER FOR 1452
    BEGIN
        ROLLBACK;
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'One of the selected skills does not exist.';
    END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF EXISTS (
        SELECT 1 FROM JSON_TABLE(p_Skills, '$[*]' COLUMNS (CertifiedOn VARCHAR(20) PATH '$.certifiedOn')) jt
        WHERE jt.CertifiedOn IS NOT NULL AND jt.CertifiedOn <> ''
          AND (jt.CertifiedOn NOT REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
               OR STR_TO_DATE(jt.CertifiedOn, '%Y-%m-%d') IS NULL)
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Certification dates must be valid dates (YYYY-MM-DD).';
    END IF;

    START TRANSACTION;

    DELETE FROM HAS_SKILL WHERE TechnicianID = p_TechnicianID;
    -- the same skill listed twice keeps the date that was given
    INSERT INTO HAS_SKILL (TechnicianID, SkillID, CertifiedOn)
    SELECT * FROM (
        SELECT p_TechnicianID AS TechnicianID, jt.SkillID,
               STR_TO_DATE(NULLIF(jt.CertifiedOn, ''), '%Y-%m-%d') AS CertifiedOn
        FROM JSON_TABLE(p_Skills, '$[*]' COLUMNS (
                 SkillID     INT         PATH '$.skillId',
                 CertifiedOn VARCHAR(20) PATH '$.certifiedOn'
             )) jt
        WHERE jt.SkillID IS NOT NULL
    ) AS new
    ON DUPLICATE KEY UPDATE CertifiedOn = COALESCE(new.CertifiedOn, HAS_SKILL.CertifiedOn);

    COMMIT;
END $$

-- Replace the zones a technician serves. At least one is required.
-- p_Zones is a JSON array of zone codes, e.g. '["T2N", "T3A"]'.
DROP PROCEDURE IF EXISTS sp_SetTechZones $$
CREATE PROCEDURE sp_SetTechZones(IN p_TechnicianID INT, IN p_Zones JSON)
BEGIN
    DECLARE EXIT HANDLER FOR 1452
    BEGIN
        ROLLBACK;
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'One of the selected zones does not exist.';
    END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    DELETE FROM SERVES WHERE TechnicianID = p_TechnicianID;
    INSERT INTO SERVES (TechnicianID, ZoneCode)
    SELECT DISTINCT p_TechnicianID, jt.ZoneCode
    FROM JSON_TABLE(p_Zones, '$[*]' COLUMNS (ZoneCode CHAR(3) PATH '$')) jt
    WHERE jt.ZoneCode IS NOT NULL;

    IF NOT EXISTS (SELECT 1 FROM SERVES WHERE TechnicianID = p_TechnicianID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Choose at least one zone you serve.';
    END IF;

    COMMIT;
END $$


-- ===================== ADMIN =====================


DELIMITER ;
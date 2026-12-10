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

-- A technician's profile. Returns four result sets:
-- details (with average rating), skills, zones served, reviews.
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


-- ===================== ADMIN =====================

-- List technicians (optionally filtered by status) with type, skills, zones and reviewer.
DROP PROCEDURE IF EXISTS sp_ListTechnicians $$
CREATE PROCEDURE sp_ListTechnicians(IN p_Status VARCHAR(10))
BEGIN
    SELECT t.UserID AS TechnicianID, u.FirstName, u.LastName, u.Email, u.DateJoined,
           t.VerificationStatus, t.YearsExperience, t.IsAvailable, t.ReviewedOn, t.RejectionNote,
           CASE WHEN i.UserID IS NOT NULL THEN 'Independent'
                WHEN ct.UserID IS NOT NULL THEN 'Carrier' END AS TechType,
           COALESCE(i.BusinessName, ct.CarrierName) AS Company,
           (SELECT GROUP_CONCAT(s.SkillName ORDER BY s.SkillName SEPARATOR ', ')
              FROM HAS_SKILL hs JOIN SKILL s ON s.SkillID = hs.SkillID
             WHERE hs.TechnicianID = t.UserID) AS Skills,
           (SELECT GROUP_CONCAT(sv.ZoneCode ORDER BY sv.ZoneCode SEPARATOR ', ')
              FROM SERVES sv WHERE sv.TechnicianID = t.UserID) AS Zones,
           CONCAT(a.FirstName, ' ', a.LastName) AS ReviewedBy
    FROM TECHNICIAN t
    JOIN USER u               ON u.UserID = t.UserID
    LEFT JOIN INDEPENDENT i   ON i.UserID = t.UserID
    LEFT JOIN CARRIER_TECH ct ON ct.UserID = t.UserID
    LEFT JOIN USER a          ON a.UserID = t.AdminID
    WHERE p_Status IS NULL OR t.VerificationStatus = p_Status
    ORDER BY FIELD(t.VerificationStatus, 'Pending', 'Verified', 'Rejected'), u.DateJoined;
END $$

-- Approve or reject a pending technician. Rejections need a reason.
DROP PROCEDURE IF EXISTS sp_ReviewTechnician $$
CREATE PROCEDURE sp_ReviewTechnician(IN p_AdminID INT, IN p_TechnicianID INT,
                                     IN p_Decision VARCHAR(10), IN p_Note VARCHAR(255))
BEGIN
    DECLARE v_Status VARCHAR(10);

    SELECT VerificationStatus INTO v_Status FROM TECHNICIAN WHERE UserID = p_TechnicianID;

    IF v_Status IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Technician not found.';
    END IF;
    IF v_Status <> 'Pending' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This technician has already been reviewed.';
    END IF;
    IF p_Decision IS NULL OR p_Decision NOT IN ('Verified', 'Rejected') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Decision must be Verified or Rejected.';
    END IF;
    IF p_Decision = 'Rejected' AND (p_Note IS NULL OR TRIM(p_Note) = '') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Please give a reason for the rejection.';
    END IF;

    UPDATE TECHNICIAN
       SET VerificationStatus = p_Decision,
           AdminID       = p_AdminID,
           ReviewedOn    = CURDATE(),
           RejectionNote = IF(p_Decision = 'Rejected', TRIM(p_Note), NULL),
           IsAvailable   = FALSE
     WHERE UserID = p_TechnicianID;
END $$

-- All requests (optionally by status) with customer, category, zone, technician and latest update.
DROP PROCEDURE IF EXISTS sp_ListRequests $$
CREATE PROCEDURE sp_ListRequests(IN p_Status VARCHAR(10))
BEGIN
    SELECT sr.RequestID, sr.Status, sr.CreatedAt, sr.PreferredTime, sr.Priority, sr.Description,
           c.Name AS Category, a.ZoneCode, a.City,
           CONCAT(cu.FirstName, ' ', cu.LastName) AS CustomerName,
           j.JobID, j.TechnicianID,
           CONCAT(tu.FirstName, ' ', tu.LastName) AS TechnicianName,
           (SELECT su.UpdateStatus FROM STATUS_UPDATE su
             WHERE su.JobID = j.JobID ORDER BY su.UpdateNo DESC LIMIT 1) AS LatestUpdate
    FROM SERVICE_REQUEST sr
    JOIN CATEGORY c  ON c.CategoryID = sr.CategoryID
    JOIN ADDRESS a   ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
    JOIN USER cu     ON cu.UserID = sr.CustomerID
    LEFT JOIN JOB j  ON j.RequestID = sr.RequestID
    LEFT JOIN USER tu ON tu.UserID = j.TechnicianID
    WHERE p_Status IS NULL OR sr.Status = p_Status
    ORDER BY FIELD(sr.Status, 'Open', 'Claimed', 'Completed', 'Cancelled'), sr.CreatedAt DESC;
END $$

-- Verified technicians who could take this request: right zone, all required skills, not the current tech.
DROP PROCEDURE IF EXISTS sp_ListEligibleTechnicians $$
CREATE PROCEDURE sp_ListEligibleTechnicians(IN p_RequestID INT)
BEGIN
    SELECT t.UserID AS TechnicianID, CONCAT(u.FirstName, ' ', u.LastName) AS TechnicianName,
           t.IsAvailable, tr.AvgRating
    FROM SERVICE_REQUEST sr
    JOIN ADDRESS a   ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
    JOIN TECHNICIAN t ON t.VerificationStatus = 'Verified'
    JOIN USER u      ON u.UserID = t.UserID
    LEFT JOIN TECHNICIAN_RATING tr ON tr.TechnicianID = t.UserID
    LEFT JOIN JOB j  ON j.RequestID = sr.RequestID
    WHERE sr.RequestID = p_RequestID
      AND (j.TechnicianID IS NULL OR t.UserID <> j.TechnicianID)
      AND (a.ZoneCode = t.CurrentZone
           OR a.ZoneCode IN (SELECT ZoneCode FROM SERVES WHERE TechnicianID = t.UserID))
      AND NOT EXISTS (
          SELECT 1 FROM REQUIRES r
          WHERE r.CategoryID = sr.CategoryID
            AND r.SkillID NOT IN (SELECT SkillID FROM HAS_SKILL WHERE TechnicianID = t.UserID)
      )
    ORDER BY t.IsAvailable DESC, tr.AvgRating DESC;
END $$

-- Move a claimed request's job to another eligible technician and log it in INTERVENES.
DROP PROCEDURE IF EXISTS sp_ReassignRequest $$
CREATE PROCEDURE sp_ReassignRequest(IN p_AdminID INT, IN p_RequestID INT, IN p_NewTechID INT)
BEGIN
    DECLARE v_Status VARCHAR(10);
    DECLARE v_JobID INT;
    DECLARE v_OldTechID INT;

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
    IF v_Status <> 'Claimed' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only claimed requests can be reassigned.';
    END IF;

    SELECT JobID, TechnicianID INTO v_JobID, v_OldTechID FROM JOB WHERE RequestID = p_RequestID;

    IF v_OldTechID = p_NewTechID THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The request is already assigned to this technician.';
    END IF;
    IF NOT EXISTS (
        SELECT 1
        FROM SERVICE_REQUEST sr
        JOIN ADDRESS a    ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
        JOIN TECHNICIAN t ON t.UserID = p_NewTechID AND t.VerificationStatus = 'Verified'
        WHERE sr.RequestID = p_RequestID
          AND (a.ZoneCode = t.CurrentZone
               OR a.ZoneCode IN (SELECT ZoneCode FROM SERVES WHERE TechnicianID = p_NewTechID))
          AND NOT EXISTS (
              SELECT 1 FROM REQUIRES r
              WHERE r.CategoryID = sr.CategoryID
                AND r.SkillID NOT IN (SELECT SkillID FROM HAS_SKILL WHERE TechnicianID = p_NewTechID)
          )
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'That technician is not verified for this zone and category.';
    END IF;

    UPDATE JOB SET TechnicianID = p_NewTechID WHERE JobID = v_JobID;

    INSERT INTO INTERVENES (AdminID, RequestID, ActionType, FromTechID, ToTechID)
    VALUES (p_AdminID, p_RequestID, 'Reassign', v_OldTechID, p_NewTechID);

    COMMIT;
END $$

-- Cancel any open or claimed request and log it in INTERVENES.
DROP PROCEDURE IF EXISTS sp_AdminCancelRequest $$
CREATE PROCEDURE sp_AdminCancelRequest(IN p_AdminID INT, IN p_RequestID INT)
BEGIN
    DECLARE v_Status VARCHAR(10);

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
    IF v_Status IN ('Completed', 'Cancelled') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This request is already finished.';
    END IF;

    UPDATE SERVICE_REQUEST SET Status = 'Cancelled' WHERE RequestID = p_RequestID;

    INSERT INTO INTERVENES (AdminID, RequestID, ActionType)
    VALUES (p_AdminID, p_RequestID, 'Cancel');

    COMMIT;
END $$


-- Dashboard and reports
-- Dashboard: headline counts, plus the 5 most recent admin actions.
DROP PROCEDURE IF EXISTS sp_AdminDashboard $$
CREATE PROCEDURE sp_AdminDashboard()
BEGIN
    SELECT (SELECT COUNT(*) FROM SERVICE_REQUEST WHERE Status = 'Open')      AS OpenRequests,
           (SELECT COUNT(*) FROM SERVICE_REQUEST WHERE Status = 'Claimed')   AS ActiveJobs,
           (SELECT COUNT(*) FROM SERVICE_REQUEST WHERE Status = 'Completed') AS CompletedJobs,
           (SELECT COUNT(*) FROM TECHNICIAN WHERE VerificationStatus = 'Pending') AS PendingTechnicians,
           (SELECT COUNT(*) FROM TECHNICIAN
             WHERE VerificationStatus = 'Verified' AND IsAvailable = TRUE)   AS TechniciansOnShift,
           (SELECT COUNT(*) FROM CUSTOMER)                                   AS Customers,
           (SELECT ROUND(AVG(Rating), 2) FROM REVIEW)                        AS AvgRating;

    SELECT iv.ActionTime, iv.ActionType, iv.RequestID,
           CONCAT(ad.FirstName, ' ', ad.LastName) AS AdminName,
           CONCAT(ft.FirstName, ' ', ft.LastName) AS FromTechnician,
           CONCAT(tt.FirstName, ' ', tt.LastName) AS ToTechnician
    FROM INTERVENES iv
    JOIN USER ad      ON ad.UserID = iv.AdminID
    LEFT JOIN USER ft ON ft.UserID = iv.FromTechID
    LEFT JOIN USER tt ON tt.UserID = iv.ToTechID
    ORDER BY iv.ActionTime DESC
    LIMIT 5;
END $$

-- Response time = minutes from request created to job accepted. Overall, then by category.
DROP PROCEDURE IF EXISTS sp_ReportResponseTimes $$
CREATE PROCEDURE sp_ReportResponseTimes()
BEGIN
    SELECT COUNT(*) AS JobsAccepted,
           ROUND(AVG(TIMESTAMPDIFF(MINUTE, sr.CreatedAt, j.AcceptedAt)), 1) AS AvgMinutes,
           MIN(TIMESTAMPDIFF(MINUTE, sr.CreatedAt, j.AcceptedAt))           AS FastestMinutes,
           MAX(TIMESTAMPDIFF(MINUTE, sr.CreatedAt, j.AcceptedAt))           AS SlowestMinutes
    FROM JOB j
    JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID;

    SELECT c.Name AS Category,
           COUNT(*) AS JobsAccepted,
           ROUND(AVG(TIMESTAMPDIFF(MINUTE, sr.CreatedAt, j.AcceptedAt)), 1) AS AvgMinutes
    FROM JOB j
    JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
    JOIN CATEGORY c         ON c.CategoryID = sr.CategoryID
    GROUP BY c.CategoryID, c.Name
    ORDER BY AvgMinutes;
END $$

-- Verified technicians ranked by average rating, then jobs completed. Shows the top p_Limit.
DROP PROCEDURE IF EXISTS sp_ReportTopTechnicians $$
CREATE PROCEDURE sp_ReportTopTechnicians(IN p_Limit INT)
BEGIN
    SELECT t.UserID AS TechnicianID,
           CONCAT(u.FirstName, ' ', u.LastName) AS TechnicianName,
           COUNT(CASE WHEN sr.Status = 'Completed' THEN j.JobID END) AS JobsCompleted,
           tr.AvgRating, tr.NumReviews,
           COALESCE(SUM(p.Amount), 0) AS TotalPaid
    FROM TECHNICIAN t
    JOIN USER u                    ON u.UserID = t.UserID
    LEFT JOIN TECHNICIAN_RATING tr ON tr.TechnicianID = t.UserID
    LEFT JOIN JOB j                ON j.TechnicianID = t.UserID
    LEFT JOIN SERVICE_REQUEST sr   ON sr.RequestID = j.RequestID
    LEFT JOIN PAYMENT p            ON p.JobID = j.JobID
    WHERE t.VerificationStatus = 'Verified'
    GROUP BY t.UserID, u.FirstName, u.LastName, tr.AvgRating, tr.NumReviews
    ORDER BY tr.AvgRating DESC, JobsCompleted DESC
    LIMIT p_Limit;
END $$

-- Customer-side vs provider-side faults, and how often they matched the category's typical side.
DROP PROCEDURE IF EXISTS sp_ReportFaultSides $$
CREATE PROCEDURE sp_ReportFaultSides()
BEGIN
    SELECT j.FaultSide,
           COUNT(*) AS Jobs,
           SUM(j.FaultSide = c.TypicalSide) AS MatchedTypicalSide
    FROM JOB j
    JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
    JOIN CATEGORY c         ON c.CategoryID = sr.CategoryID
    WHERE j.FaultSide IS NOT NULL
    GROUP BY j.FaultSide;
END $$
DELIMITER ;
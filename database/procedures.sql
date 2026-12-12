-- SameDay - procedures.sql 

USE SameDay;

DELIMITER $$

-- ===================== CUSTOMER =====================
-- A customer's profile. Returns three result sets:
-- details, phone numbers, saved addresses (InUse = a request refers to it).
DROP PROCEDURE IF EXISTS sp_GetCustomerProfile $$
CREATE PROCEDURE sp_GetCustomerProfile(IN p_CustomerID INT)
BEGIN
    SELECT u.FirstName, u.LastName, u.Email, u.DateJoined, c.PreferredContact
    FROM CUSTOMER c
    JOIN USER u ON u.UserID = c.UserID
    WHERE c.UserID = p_CustomerID;

    SELECT Phone FROM USER_PHONE WHERE UserID = p_CustomerID ORDER BY Phone;

    SELECT a.AddressNo, a.Street, a.Unit, a.City, a.Province, a.PostalCode, a.ZoneCode,
           EXISTS (SELECT 1 FROM SERVICE_REQUEST sr
                    WHERE sr.CustomerID = a.CustomerID AND sr.AddressNo = a.AddressNo) AS InUse
    FROM ADDRESS a
    WHERE a.CustomerID = p_CustomerID
    ORDER BY a.AddressNo;
END $$

-- Update name, preferred contact method and phone numbers together.
-- p_Phones is a JSON array, e.g. '["403-555-0133"]'.
DROP PROCEDURE IF EXISTS sp_UpdateCustomerProfile $$
CREATE PROCEDURE sp_UpdateCustomerProfile(IN p_CustomerID INT, IN p_FirstName VARCHAR(50),
                                          IN p_LastName VARCHAR(50), IN p_PreferredContact VARCHAR(10),
                                          IN p_Phones JSON)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF JSON_LENGTH(p_Phones) = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'At least one phone number is required.';
    END IF;

    START TRANSACTION;

    UPDATE USER SET FirstName = p_FirstName, LastName = p_LastName WHERE UserID = p_CustomerID;
    UPDATE CUSTOMER SET PreferredContact = p_PreferredContact WHERE UserID = p_CustomerID;

    DELETE FROM USER_PHONE WHERE UserID = p_CustomerID;
    INSERT INTO USER_PHONE (UserID, Phone)
    SELECT DISTINCT p_CustomerID, jt.Phone
    FROM JSON_TABLE(p_Phones, '$[*]' COLUMNS (Phone VARCHAR(20) PATH '$')) AS jt;

    COMMIT;
END $$

-- Add (p_AddressNo IS NULL) or edit one of my addresses.
-- The zone and province come from the first 3 characters of the postal code.
-- An address that a request refers to can't be edited, to keep history correct.
DROP PROCEDURE IF EXISTS sp_SaveAddress $$
CREATE PROCEDURE sp_SaveAddress(IN p_CustomerID INT, IN p_AddressNo INT, IN p_Street VARCHAR(100),
                                IN p_Unit VARCHAR(10), IN p_City VARCHAR(50), IN p_PostalCode VARCHAR(10))
BEGIN
    DECLARE v_Postal VARCHAR(10);
    DECLARE v_Province CHAR(2);
    DECLARE v_Lock INT;
    DECLARE v_No INT;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET v_Postal = UPPER(REPLACE(p_PostalCode, ' ', ''));
    IF NOT v_Postal REGEXP '^[A-Z][0-9][A-Z][0-9][A-Z][0-9]$' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Enter a postal code like T2N 1N4.';
    END IF;
    SET v_Postal = CONCAT(LEFT(v_Postal, 3), ' ', RIGHT(v_Postal, 3));

    SET v_Province = (SELECT Province FROM ZONE WHERE ZoneCode = LEFT(v_Postal, 3));
    IF v_Province IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'SameDay doesn''t serve that postal code yet.';
    END IF;

    START TRANSACTION;

    -- lock the customer so two new addresses can't get the same number
    SELECT UserID INTO v_Lock FROM CUSTOMER WHERE UserID = p_CustomerID FOR UPDATE;

    IF p_AddressNo IS NULL THEN
        SELECT COALESCE(MAX(AddressNo), 0) + 1 INTO v_No FROM ADDRESS WHERE CustomerID = p_CustomerID;
        INSERT INTO ADDRESS (CustomerID, AddressNo, Street, Unit, City, Province, PostalCode, ZoneCode)
        VALUES (p_CustomerID, v_No, p_Street, NULLIF(TRIM(p_Unit), ''), p_City,
                v_Province, v_Postal, LEFT(v_Postal, 3));
    ELSE
        SET v_No = p_AddressNo;
        IF NOT EXISTS (SELECT 1 FROM ADDRESS WHERE CustomerID = p_CustomerID AND AddressNo = v_No) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Address not found.';
        END IF;
        IF EXISTS (SELECT 1 FROM SERVICE_REQUEST WHERE CustomerID = p_CustomerID AND AddressNo = v_No) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This address is used by a request and can''t be changed.';
        END IF;
        UPDATE ADDRESS
           SET Street = p_Street, Unit = NULLIF(TRIM(p_Unit), ''), City = p_City,
               Province = v_Province, PostalCode = v_Postal, ZoneCode = LEFT(v_Postal, 3)
         WHERE CustomerID = p_CustomerID AND AddressNo = v_No;
    END IF;

    COMMIT;

    SELECT v_No AS AddressNo;
END $$

-- Remove one of my addresses, unless a request refers to it.
DROP PROCEDURE IF EXISTS sp_DeleteAddress $$
CREATE PROCEDURE sp_DeleteAddress(IN p_CustomerID INT, IN p_AddressNo INT)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM ADDRESS WHERE CustomerID = p_CustomerID AND AddressNo = p_AddressNo) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Address not found.';
    END IF;
    IF EXISTS (SELECT 1 FROM SERVICE_REQUEST WHERE CustomerID = p_CustomerID AND AddressNo = p_AddressNo) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This address is used by a request and can''t be removed.';
    END IF;

    DELETE FROM ADDRESS WHERE CustomerID = p_CustomerID AND AddressNo = p_AddressNo;
END $$

DROP PROCEDURE IF EXISTS sp_SubmitRequest $$
CREATE PROCEDURE sp_SubmitRequest(IN p_CustomerID INT, IN p_AddressNo INT, IN p_CategoryID INT,
                                  IN p_Priority VARCHAR(10), IN p_PreferredTime DATETIME,
                                  IN p_Description VARCHAR(500))
BEGIN
    DECLARE v_Zone CHAR(3);
    DECLARE v_RequestID INT;
    DECLARE v_Notified INT;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET v_Zone = (SELECT ZoneCode FROM ADDRESS WHERE CustomerID = p_CustomerID AND AddressNo = p_AddressNo);
    IF v_Zone IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Choose one of your saved addresses.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM CATEGORY WHERE CategoryID = p_CategoryID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Choose a problem category.';
    END IF;
    -- a category with no required skills (like Other) only makes sense with a description
    IF NOT EXISTS (SELECT 1 FROM REQUIRES WHERE CategoryID = p_CategoryID)
       AND NULLIF(TRIM(p_Description), '') IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Describe the problem so technicians know what it is.';
    END IF;
    IF p_PreferredTime < NOW() - INTERVAL 5 MINUTE THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The preferred time can''t be in the past.';
    END IF;

    START TRANSACTION;

    INSERT INTO SERVICE_REQUEST (Description, PreferredTime, Priority, CustomerID, AddressNo, CategoryID)
    VALUES (NULLIF(TRIM(p_Description), ''), p_PreferredTime, p_Priority,
            p_CustomerID, p_AddressNo, p_CategoryID);
    SET v_RequestID = LAST_INSERT_ID();

    INSERT INTO NOTIFIED (RequestID, TechnicianID)
    SELECT v_RequestID, t.UserID
    FROM TECHNICIAN t
    WHERE t.VerificationStatus = 'Verified'
      AND t.IsAvailable = TRUE
      AND (t.CurrentZone = v_Zone
           OR EXISTS (SELECT 1 FROM SERVES s WHERE s.TechnicianID = t.UserID AND s.ZoneCode = v_Zone))
      AND NOT EXISTS (
          SELECT 1 FROM REQUIRES r
          WHERE r.CategoryID = p_CategoryID
            AND NOT EXISTS (SELECT 1 FROM HAS_SKILL h
                             WHERE h.TechnicianID = t.UserID AND h.SkillID = r.SkillID)
      );
    SET v_Notified = ROW_COUNT();

    COMMIT;

    SELECT v_RequestID AS RequestID, v_Notified AS Notified;
END $$

-- All my requests, newest first, with the assigned technician if any.
DROP PROCEDURE IF EXISTS sp_GetMyRequests $$
CREATE PROCEDURE sp_GetMyRequests(IN p_CustomerID INT)
BEGIN
    SELECT sr.RequestID, sr.Status, sr.Priority, sr.CreatedAt, sr.PreferredTime,
           c.Name AS Category, a.Street, a.City,
           CONCAT(u.FirstName, ' ', u.LastName) AS Technician,
           (SELECT su.UpdateStatus FROM STATUS_UPDATE su
             WHERE su.JobID = j.JobID ORDER BY su.UpdateNo DESC LIMIT 1) AS LatestUpdate
    FROM SERVICE_REQUEST sr
    JOIN CATEGORY c  ON c.CategoryID = sr.CategoryID
    JOIN ADDRESS a   ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
    LEFT JOIN JOB j  ON j.RequestID = sr.RequestID
    LEFT JOIN USER u ON u.UserID = j.TechnicianID
    WHERE sr.CustomerID = p_CustomerID
    ORDER BY sr.CreatedAt DESC;
END $$

-- One of my requests. Returns three result sets: the request (with job,
-- technician, payment and review), status updates, technician's skills.
DROP PROCEDURE IF EXISTS sp_GetMyRequestDetail $$
CREATE PROCEDURE sp_GetMyRequestDetail(IN p_CustomerID INT, IN p_RequestID INT)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM SERVICE_REQUEST WHERE RequestID = p_RequestID AND CustomerID = p_CustomerID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Request not found.';
    END IF;

    SELECT sr.RequestID, sr.Status, sr.Priority, sr.CreatedAt, sr.PreferredTime, sr.Description,
           c.Name AS Category, a.Street, a.Unit, a.City, a.Province, a.PostalCode,
           j.JobID, j.AcceptedAt, j.FaultSide, j.Price,
           u.FirstName AS TechFirstName, u.LastName AS TechLastName,
           (SELECT GROUP_CONCAT(Phone SEPARATOR ', ') FROM USER_PHONE WHERE UserID = j.TechnicianID) AS TechPhones,
           tr.AvgRating, tr.NumReviews,
           p.Amount, p.Method, p.PaidAt,
           r.Rating, r.Comment
    FROM SERVICE_REQUEST sr
    JOIN CATEGORY c  ON c.CategoryID = sr.CategoryID
    JOIN ADDRESS a   ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
    LEFT JOIN JOB j  ON j.RequestID = sr.RequestID
    LEFT JOIN USER u ON u.UserID = j.TechnicianID
    LEFT JOIN TECHNICIAN_RATING tr ON tr.TechnicianID = j.TechnicianID
    LEFT JOIN PAYMENT p ON p.JobID = j.JobID
    LEFT JOIN REVIEW r  ON r.JobID = j.JobID
    WHERE sr.RequestID = p_RequestID;

    SELECT su.UpdateNo, su.UpdateStatus, su.UpdatedAt, su.Note
    FROM STATUS_UPDATE su
    JOIN JOB j ON j.JobID = su.JobID
    WHERE j.RequestID = p_RequestID
    ORDER BY su.UpdateNo;

    SELECT s.SkillName
    FROM JOB j
    JOIN HAS_SKILL h ON h.TechnicianID = j.TechnicianID
    JOIN SKILL s     ON s.SkillID = h.SkillID
    WHERE j.RequestID = p_RequestID
    ORDER BY s.SkillName;
END $$

-- Cancel my request. Allowed while it's Open, or Claimed with no status
-- update yet (the technician hasn't set off).
DROP PROCEDURE IF EXISTS sp_CancelMyRequest $$
CREATE PROCEDURE sp_CancelMyRequest(IN p_CustomerID INT, IN p_RequestID INT)
BEGIN
    DECLARE v_Status VARCHAR(10);
    DECLARE v_JobID INT;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SET v_Status = (SELECT Status FROM SERVICE_REQUEST
                     WHERE RequestID = p_RequestID AND CustomerID = p_CustomerID FOR UPDATE);
    IF v_Status IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Request not found.';
    END IF;
    IF v_Status NOT IN ('Open', 'Claimed') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This request can no longer be cancelled.';
    END IF;

    -- lock the job so the technician can't post an update at the same moment
    SET v_JobID = (SELECT JobID FROM JOB WHERE RequestID = p_RequestID FOR UPDATE);
    IF EXISTS (SELECT 1 FROM STATUS_UPDATE WHERE JobID = v_JobID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The technician is already on the way, so it can''t be cancelled.';
    END IF;

    UPDATE SERVICE_REQUEST SET Status = 'Cancelled' WHERE RequestID = p_RequestID;

    COMMIT;
END $$

-- Record my payment for a completed job (once per job).
-- The amount is the price the technician set when completing the job.
DROP PROCEDURE IF EXISTS sp_RecordPayment $$
CREATE PROCEDURE sp_RecordPayment(IN p_CustomerID INT, IN p_RequestID INT, IN p_Method VARCHAR(15))
BEGIN
    DECLARE v_JobID INT;
    DECLARE v_Price DECIMAL(8,2);
    DECLARE EXIT HANDLER FOR 1062
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment has already been recorded.';

    SELECT j.JobID, j.Price INTO v_JobID, v_Price
    FROM JOB j
    JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
    WHERE sr.RequestID = p_RequestID AND sr.CustomerID = p_CustomerID;

    IF v_JobID IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No job found for this request.';
    END IF;

    -- trg_payment_before_insert checks the job is completed
    INSERT INTO PAYMENT (Amount, Method, JobID) VALUES (v_Price, p_Method, v_JobID);
END $$

-- Review the technician for a completed job (once per job).
DROP PROCEDURE IF EXISTS sp_AddReview $$
CREATE PROCEDURE sp_AddReview(IN p_CustomerID INT, IN p_RequestID INT,
                              IN p_Rating INT, IN p_Comment VARCHAR(500))
BEGIN
    DECLARE v_JobID INT;
    DECLARE EXIT HANDLER FOR 1062
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You have already reviewed this job.';

    SET v_JobID = (SELECT j.JobID FROM JOB j
                     JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
                    WHERE sr.RequestID = p_RequestID AND sr.CustomerID = p_CustomerID);
    IF v_JobID IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No job found for this request.';
    END IF;

    INSERT INTO REVIEW (Rating, Comment, JobID) VALUES (p_Rating, NULLIF(TRIM(p_Comment), ''), v_JobID);
END $$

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
    IF v_Status = 'Cancelled' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This request was cancelled.';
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

-- One job for the technician who has it. Returns two result sets:
-- the job with its request, customer and address; and the status updates.
DROP PROCEDURE IF EXISTS sp_GetJobDetail $$
CREATE PROCEDURE sp_GetJobDetail(IN p_TechnicianID INT, IN p_JobID INT)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM JOB WHERE JobID = p_JobID AND TechnicianID = p_TechnicianID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Job not found.';
    END IF;

    SELECT j.JobID, j.AcceptedAt, j.FaultSide, j.Price,
           sr.RequestID, sr.Status, sr.CreatedAt, sr.Description, sr.PreferredTime, sr.Priority,
           c.Name AS Category, c.TypicalSide,
           u.FirstName, u.LastName, u.Email,
           (SELECT GROUP_CONCAT(Phone SEPARATOR ', ') FROM USER_PHONE WHERE UserID = u.UserID) AS Phones,
           a.Street, a.Unit, a.City, a.Province, a.PostalCode,
           p.Method AS PaymentMethod, p.PaidAt
    FROM JOB j
    JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
    JOIN CATEGORY c         ON c.CategoryID = sr.CategoryID
    JOIN ADDRESS a          ON a.CustomerID = sr.CustomerID AND a.AddressNo = sr.AddressNo
    JOIN USER u             ON u.UserID = sr.CustomerID
    LEFT JOIN PAYMENT p     ON p.JobID = j.JobID
    WHERE j.JobID = p_JobID;

    SELECT UpdateNo, UpdateStatus, UpdatedAt, Note
    FROM STATUS_UPDATE
    WHERE JobID = p_JobID
    ORDER BY UpdateNo;
END $$

-- Post the next status update on one of my jobs. Updates can't go backwards
-- (e.g. En route after In progress), but In progress can be posted more than once.
-- p_Price is what the technician charges and is only used (and required) for Completed.
DROP PROCEDURE IF EXISTS sp_AddStatusUpdate $$
CREATE PROCEDURE sp_AddStatusUpdate(IN p_TechnicianID INT, IN p_JobID INT,
                                    IN p_Status VARCHAR(15), IN p_Note VARCHAR(255), IN p_Price DECIMAL(8,2))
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
    IF p_Status = 'Completed' AND (p_Price IS NULL OR p_Price < 0) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Enter the amount to charge before completing the job.';
    END IF;

    IF p_Status = 'Completed' THEN
        UPDATE JOB SET Price = p_Price WHERE JobID = p_JobID;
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
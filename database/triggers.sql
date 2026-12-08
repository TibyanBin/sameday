-- SameDay - triggers.sql (run after schema.sql)
USE SameDay;

-- Use $$ to end statements so the ; inside each trigger body doesn't end it early
DELIMITER $$

-- Disjoint user roles
-- A user can have only one role: Customer, Technician or Administrator
DROP TRIGGER IF EXISTS trg_customer_disjoint $$
CREATE TRIGGER trg_customer_disjoint
BEFORE INSERT ON CUSTOMER
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM TECHNICIAN WHERE UserID = NEW.UserID)
    OR EXISTS (SELECT 1 FROM ADMINISTRATOR WHERE UserID = NEW.UserID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'THIS USER ALREADY HAS ANOTHER ROLE.'; 
    END IF;

END $$

DROP TRIGGER IF EXISTS trg_technician_disjoint $$
CREATE TRIGGER trg_technician_disjoint
BEFORE INSERT ON TECHNICIAN
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM CUSTOMER      WHERE UserID = NEW.UserID)
    OR EXISTS (SELECT 1 FROM ADMINISTRATOR WHERE UserID = NEW.UserID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'THIS USER ALREADY HAS ANOTHER ROLE.';
    END IF;
END $$

DROP TRIGGER IF EXISTS trg_admin_disjoint $$
CREATE TRIGGER trg_admin_disjoint
BEFORE INSERT ON ADMINISTRATOR
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM CUSTOMER   WHERE UserID = NEW.UserID)
    OR EXISTS (SELECT 1 FROM TECHNICIAN WHERE UserID = NEW.UserID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'THIS USER ALREADY HAS ANOTHER ROLE.';
    END IF;
END $$


-- Disjoint technician types: a technician is Independent OR Carrier, never both
DROP TRIGGER IF EXISTS trg_independent_disjoint $$
CREATE TRIGGER trg_independent_disjoint
BEFORE INSERT ON INDEPENDENT
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM CARRIER_TECH WHERE UserID = NEW.UserID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'THIS TECHNICIAN IS ALREADY A CARRIER TECHNICIAN.'; 
    END IF;

END $$

DROP TRIGGER IF EXISTS trg_carrier_disjoint $$
CREATE TRIGGER trg_carrier_disjoint
BEFORE INSERT ON CARRIER_TECH
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM INDEPENDENT WHERE UserID = NEW.UserID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'THIS TECHNICIAN IS ALREADY AN INDEPENDENT TECHNICIAN.';
    END IF;
END $$

-- Claiming a job
-- Only an Open request can be claimed, and only by a Verified technician
DROP TRIGGER IF EXISTS trg_job_before_insert $$
CREATE TRIGGER trg_job_before_insert
BEFORE INSERT ON JOB
FOR EACH ROW
BEGIN
    IF (SELECT Status FROM SERVICE_REQUEST WHERE RequestID = NEW.RequestID) <> 'Open' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This request is no longer open.';
    END IF;
    IF (SELECT VerificationStatus FROM TECHNICIAN WHERE UserID = NEW.TechnicianID) <> 'Verified' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only verified technicians can take jobs.';
    END IF;
END $$

-- After a job row is saved, the request becomes Claimed automatically
DROP TRIGGER IF EXISTS trg_job_after_insert $$
CREATE TRIGGER trg_job_after_insert
AFTER INSERT ON JOB
FOR EACH ROW
BEGIN
    UPDATE SERVICE_REQUEST SET Status = 'Claimed' WHERE RequestID = NEW.RequestID;
END $$

-- Reassigning a job
-- An admin can only reassign a job to a Verified technician
DROP TRIGGER IF EXISTS trg_job_before_update $$
CREATE TRIGGER trg_job_before_update
BEFORE UPDATE ON JOB
FOR EACH ROW
BEGIN
    IF NEW.TechnicianID <> OLD.TechnicianID
       AND (SELECT VerificationStatus FROM TECHNICIAN WHERE UserID = NEW.TechnicianID) <> 'Verified' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Jobs can only be reassigned to verified technicians.';
    END IF;
END $$


-- Status updates
-- Updates can only be posted while the request is Claimed (active)
DROP TRIGGER IF EXISTS trg_status_before_insert $$
CREATE TRIGGER trg_status_before_insert
BEFORE INSERT ON STATUS_UPDATE
FOR EACH ROW
BEGIN
    IF (SELECT sr.Status FROM JOB j
          JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
         WHERE j.JobID = NEW.JobID) <> 'Claimed' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Status updates can only be posted on an active job.';
    END IF;
END $$

-- Posting a 'Completed' update marks the request Completed automatically
DROP TRIGGER IF EXISTS trg_status_after_insert $$
CREATE TRIGGER trg_status_after_insert
AFTER INSERT ON STATUS_UPDATE
FOR EACH ROW
BEGIN
    IF NEW.UpdateStatus = 'Completed' THEN
        UPDATE SERVICE_REQUEST SET Status = 'Completed'
         WHERE RequestID = (SELECT RequestID FROM JOB WHERE JobID = NEW.JobID);
    END IF;
END $$

-- Payments and reviews only for completed jobs
-- Payment and review rows are rejected unless the request is Completed
DROP TRIGGER IF EXISTS trg_payment_before_insert $$
CREATE TRIGGER trg_payment_before_insert
BEFORE INSERT ON PAYMENT
FOR EACH ROW
BEGIN
    IF (SELECT sr.Status FROM JOB j
          JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
         WHERE j.JobID = NEW.JobID) <> 'Completed' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment can only be recorded for a completed job.';
    END IF;
END $$

DROP TRIGGER IF EXISTS trg_review_before_insert $$
CREATE TRIGGER trg_review_before_insert
BEFORE INSERT ON REVIEW
FOR EACH ROW
BEGIN
    IF (SELECT sr.Status FROM JOB j
          JOIN SERVICE_REQUEST sr ON sr.RequestID = j.RequestID
         WHERE j.JobID = NEW.JobID) <> 'Completed' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A review can only be left for a completed job.';
    END IF;
END $$

-- Completed or Cancelled requests are final
-- Blocks reopening or changing a request once it is Completed or Cancelled
DROP TRIGGER IF EXISTS trg_request_before_update $$
CREATE TRIGGER trg_request_before_update
BEFORE UPDATE ON SERVICE_REQUEST
FOR EACH ROW
BEGIN
    IF OLD.Status IN ('Completed', 'Cancelled') AND NEW.Status <> OLD.Status THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This request is already finished and cannot be changed.';
    END IF;
END $$

-- Switch back to the normal ; delimiter
DELIMITER ;
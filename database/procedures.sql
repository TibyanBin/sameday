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


-- ===================== ADMIN =====================


DELIMITER ;
-- =====================================================================
-- SameDay - CPSC 471 Group 1
-- schema.sql : creates the database, all tables and views.
-- Group Members: Samra Shereen, Md Tibyan Bin Alam, Sunny Singh
--
-- Run order:  schema.sql  ->  triggers.sql  ->  procedures.sql  ->  seed.sql
-- WARNING: running this file DELETES the existing SameDay database.
-- =====================================================================

DROP DATABASE IF EXISTS SameDay;
CREATE DATABASE SameDay;
USE SameDay;

-- ---------------------------------------------------------------------
-- ZONE: a service zone = first 3 characters of a postal code (e.g. T2N).
-- Created first because TECHNICIAN and ADDRESS point to it.
-- ---------------------------------------------------------------------
CREATE TABLE ZONE (
    ZoneCode  CHAR(3)     PRIMARY KEY,
    Region    VARCHAR(50) NOT NULL,
    Province  CHAR(2)     NOT NULL
);

-- ---------------------------------------------------------------------
-- USER (superclass) and its three subclasses.
-- Every subclass table uses the same UserID as its primary key and
-- points back to USER, so deleting a USER deletes their role row too.
-- ---------------------------------------------------------------------
CREATE TABLE USER (
    UserID        INT AUTO_INCREMENT PRIMARY KEY,
    FirstName     VARCHAR(50)  NOT NULL,
    LastName      VARCHAR(50)  NOT NULL,
    Email         VARCHAR(100) NOT NULL UNIQUE,
    PasswordHash  VARCHAR(255) NOT NULL,          
    DateJoined    DATE         NOT NULL DEFAULT (CURRENT_DATE)
);

-- Multivalued attribute: one user can have several phone numbers.
CREATE TABLE USER_PHONE (
    UserID  INT         NOT NULL,
    Phone   VARCHAR(20) NOT NULL,
    PRIMARY KEY (UserID, Phone),
    FOREIGN KEY (UserID) REFERENCES USER(UserID) ON DELETE CASCADE
);

CREATE TABLE CUSTOMER (
    UserID            INT         PRIMARY KEY,
    PreferredContact  VARCHAR(10) NOT NULL DEFAULT 'Email',
    FOREIGN KEY (UserID) REFERENCES USER(UserID) ON DELETE CASCADE,
    CHECK (PreferredContact IN ('Email', 'Phone', 'SMS'))
);

CREATE TABLE ADMINISTRATOR (
    UserID       INT PRIMARY KEY,
    AccessLevel  INT NOT NULL DEFAULT 1,           -- 1 = regular, 3 = highest
    FOREIGN KEY (UserID) REFERENCES USER(UserID) ON DELETE CASCADE,
    CHECK (AccessLevel BETWEEN 1 AND 3)
);

-- CHANGE from Progress Report 3:
--   VerifiedOn -> ReviewedOn. AdminID + ReviewedOn are now stored for
--   BOTH Verified and Rejected technicians, so we know which admin
--   rejected someone. Pending technicians have neither.
CREATE TABLE TECHNICIAN (
    UserID              INT          PRIMARY KEY,
    VerificationStatus  VARCHAR(10)  NOT NULL DEFAULT 'Pending',
    IsAvailable         BOOLEAN      NOT NULL DEFAULT FALSE,
    YearsExperience     INT          NOT NULL DEFAULT 0,
    AdminID             INT          NULL,        -- admin who reviewed them
    ReviewedOn          DATE         NULL,        -- date they were reviewed
    RejectionNote       VARCHAR(255) NULL,        -- only for Rejected
    CurrentZone         CHAR(3)      NULL,        -- live location (optional)
    LocationUpdatedAt   DATETIME     NULL,
    FOREIGN KEY (UserID)      REFERENCES USER(UserID)          ON DELETE CASCADE,
    FOREIGN KEY (AdminID)     REFERENCES ADMINISTRATOR(UserID),
    FOREIGN KEY (CurrentZone) REFERENCES ZONE(ZoneCode)        ON DELETE SET NULL,
    CHECK (VerificationStatus IN ('Pending', 'Verified', 'Rejected')),
    CHECK (YearsExperience >= 0),
    -- Pending  -> no reviewer;  Verified/Rejected -> reviewer + date required
    CHECK (
        (VerificationStatus = 'Pending'  AND AdminID IS NULL     AND ReviewedOn IS NULL)
     OR (VerificationStatus <> 'Pending' AND AdminID IS NOT NULL AND ReviewedOn IS NOT NULL)
    ),
    -- Only Rejected technicians carry a rejection note
    CHECK (
        (VerificationStatus = 'Rejected'  AND RejectionNote IS NOT NULL)
     OR (VerificationStatus <> 'Rejected' AND RejectionNote IS NULL)
    )
);

-- Technician subclasses (disjoint: enforced in triggers.sql)
CREATE TABLE INDEPENDENT (
    UserID        INT          PRIMARY KEY,
    BusinessName  VARCHAR(100) NOT NULL,
    HourlyRate    DECIMAL(6,2) NOT NULL,
    FOREIGN KEY (UserID) REFERENCES TECHNICIAN(UserID) ON DELETE CASCADE,
    CHECK (HourlyRate > 0)
);

CREATE TABLE CARRIER_TECH (
    UserID       INT         PRIMARY KEY,
    CarrierName  VARCHAR(50) NOT NULL,
    EmployeeNo   VARCHAR(20) NOT NULL,
    FOREIGN KEY (UserID) REFERENCES TECHNICIAN(UserID) ON DELETE CASCADE,
    UNIQUE (CarrierName, EmployeeNo)      -- employee numbers unique per carrier
);

-- ---------------------------------------------------------------------
-- ADDRESS: weak entity owned by CUSTOMER (numbered 1, 2, 3... per customer).
-- The zone must equal the first 3 characters of the postal code.
-- ---------------------------------------------------------------------
CREATE TABLE ADDRESS (
    CustomerID  INT          NOT NULL,
    AddressNo   INT          NOT NULL,
    Street      VARCHAR(100) NOT NULL,
    Unit        VARCHAR(10)  NULL,
    City        VARCHAR(50)  NOT NULL,
    Province    CHAR(2)      NOT NULL,
    PostalCode  CHAR(7)      NOT NULL,           -- e.g. 'T2N 1N4'
    ZoneCode    CHAR(3)      NOT NULL,
    PRIMARY KEY (CustomerID, AddressNo),
    FOREIGN KEY (CustomerID) REFERENCES CUSTOMER(UserID) ON DELETE CASCADE,
    FOREIGN KEY (ZoneCode)   REFERENCES ZONE(ZoneCode),
    CHECK (ZoneCode = LEFT(PostalCode, 3))
);

-- ---------------------------------------------------------------------
-- CATEGORY and SKILL (managed by administrators)
-- ---------------------------------------------------------------------
CREATE TABLE CATEGORY (
    CategoryID   INT AUTO_INCREMENT PRIMARY KEY,
    Name         VARCHAR(50)  NOT NULL UNIQUE,
    Description  VARCHAR(255) NULL,
    TypicalSide  VARCHAR(10)  NOT NULL,           -- where the fault usually is
    CHECK (TypicalSide IN ('Customer', 'Provider'))
);

CREATE TABLE SKILL (
    SkillID      INT AUTO_INCREMENT PRIMARY KEY,
    SkillName    VARCHAR(50)  NOT NULL UNIQUE,
    Description  VARCHAR(255) NULL
);

-- ---------------------------------------------------------------------
-- Many-to-many relationships
-- ---------------------------------------------------------------------
-- Skills a category requires
CREATE TABLE REQUIRES (
    CategoryID  INT NOT NULL,
    SkillID     INT NOT NULL,
    PRIMARY KEY (CategoryID, SkillID),
    FOREIGN KEY (CategoryID) REFERENCES CATEGORY(CategoryID) ON DELETE CASCADE,
    FOREIGN KEY (SkillID)    REFERENCES SKILL(SkillID)       ON DELETE CASCADE
);

-- Skills a technician has
CREATE TABLE HAS_SKILL (
    TechnicianID  INT  NOT NULL,
    SkillID       INT  NOT NULL,
    CertifiedOn   DATE NULL,
    PRIMARY KEY (TechnicianID, SkillID),
    FOREIGN KEY (TechnicianID) REFERENCES TECHNICIAN(UserID) ON DELETE CASCADE,
    FOREIGN KEY (SkillID)      REFERENCES SKILL(SkillID)     ON DELETE CASCADE
);

-- Zones a technician serves
CREATE TABLE SERVES (
    TechnicianID  INT     NOT NULL,
    ZoneCode      CHAR(3) NOT NULL,
    PRIMARY KEY (TechnicianID, ZoneCode),
    FOREIGN KEY (TechnicianID) REFERENCES TECHNICIAN(UserID) ON DELETE CASCADE,
    FOREIGN KEY (ZoneCode)     REFERENCES ZONE(ZoneCode)     ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- SERVICE_REQUEST: what a customer submits.
-- The (CustomerID, AddressNo) foreign key guarantees the address
-- belongs to the same customer who made the request.
-- ---------------------------------------------------------------------
CREATE TABLE SERVICE_REQUEST (
    RequestID      INT AUTO_INCREMENT PRIMARY KEY,
    Status         VARCHAR(10)  NOT NULL DEFAULT 'Open',
    CreatedAt      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    Description    VARCHAR(500) NULL,
    PreferredTime  DATETIME     NOT NULL,
    Priority       VARCHAR(10)  NOT NULL DEFAULT 'Medium',
    CustomerID     INT          NOT NULL,
    AddressNo      INT          NOT NULL,
    CategoryID     INT          NOT NULL,
    FOREIGN KEY (CustomerID)            REFERENCES CUSTOMER(UserID),
    FOREIGN KEY (CustomerID, AddressNo) REFERENCES ADDRESS(CustomerID, AddressNo),
    FOREIGN KEY (CategoryID)            REFERENCES CATEGORY(CategoryID),
    CHECK (Status   IN ('Open', 'Claimed', 'Completed', 'Cancelled')),
    CHECK (Priority IN ('Low', 'Medium', 'High'))
);

-- Multivalued attribute: photos (stored as file paths, not the images)
CREATE TABLE REQUEST_PHOTO (
    RequestID  INT          NOT NULL,
    Photo      VARCHAR(255) NOT NULL,
    PRIMARY KEY (RequestID, Photo),
    FOREIGN KEY (RequestID) REFERENCES SERVICE_REQUEST(RequestID) ON DELETE CASCADE
);

-- Which technicians were notified about which request, and when
CREATE TABLE NOTIFIED (
    RequestID     INT      NOT NULL,
    TechnicianID  INT      NOT NULL,
    NotifiedAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (RequestID, TechnicianID),
    FOREIGN KEY (RequestID)    REFERENCES SERVICE_REQUEST(RequestID) ON DELETE CASCADE,
    FOREIGN KEY (TechnicianID) REFERENCES TECHNICIAN(UserID)         ON DELETE CASCADE
);

-- CHANGE from Progress Report 3:
--   Old primary key (AdminID, RequestID) only allowed ONE action per
--   admin per request. Now each action gets its own InterventionID, so
--   an admin can reassign a request and later cancel it. For reassigns
--   we also record who the job moved from and to.
CREATE TABLE INTERVENES (
    InterventionID  INT AUTO_INCREMENT PRIMARY KEY,
    AdminID         INT         NOT NULL,
    RequestID       INT         NOT NULL,
    ActionType      VARCHAR(10) NOT NULL,
    ActionTime      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FromTechID      INT         NULL,             -- reassign only
    ToTechID        INT         NULL,             -- reassign only
    FOREIGN KEY (AdminID)    REFERENCES ADMINISTRATOR(UserID)     ON DELETE CASCADE,
    FOREIGN KEY (RequestID)  REFERENCES SERVICE_REQUEST(RequestID) ON DELETE CASCADE,
    FOREIGN KEY (FromTechID) REFERENCES TECHNICIAN(UserID),
    FOREIGN KEY (ToTechID)   REFERENCES TECHNICIAN(UserID),
    CHECK (ActionType IN ('Reassign', 'Cancel'))
);

-- ---------------------------------------------------------------------
-- JOB: created when a technician claims a request (max one per request).
-- ---------------------------------------------------------------------
CREATE TABLE JOB (
    JobID         INT AUTO_INCREMENT PRIMARY KEY,
    AcceptedAt    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FaultSide     VARCHAR(10) NULL,
    Price         DECIMAL(8,2) NULL,              -- what the technician charged, set when completing
    RequestID     INT         NOT NULL UNIQUE,    -- UNIQUE = one job per request
    TechnicianID  INT         NOT NULL,
    FOREIGN KEY (RequestID)    REFERENCES SERVICE_REQUEST(RequestID),
    FOREIGN KEY (TechnicianID) REFERENCES TECHNICIAN(UserID),
    CHECK (FaultSide IN ('Customer', 'Provider')),
    CHECK (Price >= 0)
);

-- Weak entity owned by JOB: progress updates numbered 1, 2, 3...
CREATE TABLE STATUS_UPDATE (
    JobID         INT          NOT NULL,
    UpdateNo      INT          NOT NULL,
    UpdateStatus  VARCHAR(15)  NOT NULL,
    UpdatedAt     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    Note          VARCHAR(255) NULL,
    PRIMARY KEY (JobID, UpdateNo),
    FOREIGN KEY (JobID) REFERENCES JOB(JobID) ON DELETE CASCADE,
    CHECK (UpdateStatus IN ('En route', 'In progress', 'Completed'))
);

-- At most one review per job
CREATE TABLE REVIEW (
    ReviewID    INT AUTO_INCREMENT PRIMARY KEY,
    Rating      INT          NOT NULL,
    Comment     VARCHAR(500) NULL,
    ReviewDate  DATE         NOT NULL DEFAULT (CURRENT_DATE),
    JobID       INT          NOT NULL UNIQUE,
    FOREIGN KEY (JobID) REFERENCES JOB(JobID),
    CHECK (Rating BETWEEN 1 AND 5)
);

-- At most one payment per job (recorded, not processed)
CREATE TABLE PAYMENT (
    PaymentID  INT AUTO_INCREMENT PRIMARY KEY,
    Amount     DECIMAL(8,2) NOT NULL,
    Method     VARCHAR(15)  NOT NULL,
    PaidAt     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    JobID      INT          NOT NULL UNIQUE,
    FOREIGN KEY (JobID) REFERENCES JOB(JobID),
    CHECK (Amount >= 0),
    CHECK (Method IN ('Credit card', 'Debit', 'Cash', 'E-transfer'))
);

-- ---------------------------------------------------------------------
-- VIEW: derived attribute AvgRating, calculated from reviews.
-- A view is a saved SELECT you can query like a table.
-- ---------------------------------------------------------------------
CREATE VIEW TECHNICIAN_RATING AS
SELECT  t.UserID              AS TechnicianID,
        u.FirstName,
        u.LastName,
        COUNT(r.ReviewID)     AS NumReviews,
        ROUND(AVG(r.Rating), 2) AS AvgRating
FROM        TECHNICIAN t
JOIN        USER   u ON u.UserID       = t.UserID
LEFT JOIN   JOB    j ON j.TechnicianID = t.UserID
LEFT JOIN   REVIEW r ON r.JobID        = j.JobID
GROUP BY t.UserID, u.FirstName, u.LastName;
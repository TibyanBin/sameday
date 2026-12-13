-- SameDay (CPSC 471, Group 1)
-- Samra Shereen, Md Tibyan Bin Alam, Sunny Singh
--
-- Creates the database, tables and the rating view.
-- Load order: schema, triggers, procedures, seed.
-- Note: this drops the old SameDay database first, so any data in it is lost.

DROP DATABASE IF EXISTS SameDay;
CREATE DATABASE SameDay;
USE SameDay;

-- Zones are the first 3 characters of a postal code (T2N, T3A, ...).
-- This goes first since TECHNICIAN and ADDRESS both reference it.
CREATE TABLE ZONE (
    ZoneCode  CHAR(3)     PRIMARY KEY,
    Region    VARCHAR(50) NOT NULL,
    Province  CHAR(2)     NOT NULL
);

-- USER and its three subclasses. Each subclass uses the UserID as its key,
-- so deleting a user also deletes their customer/technician/admin row.
CREATE TABLE USER (
    UserID        INT AUTO_INCREMENT PRIMARY KEY,
    FirstName     VARCHAR(50)  NOT NULL,
    LastName      VARCHAR(50)  NOT NULL,
    Email         VARCHAR(100) NOT NULL UNIQUE,
    PasswordHash  VARCHAR(255) NOT NULL,          
    DateJoined    DATE         NOT NULL DEFAULT (CURRENT_DATE)
);

-- Phone is multivalued, so it gets its own table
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
    AccessLevel  INT NOT NULL DEFAULT 1,           -- 1 to 3, 3 is the highest
    FOREIGN KEY (UserID) REFERENCES USER(UserID) ON DELETE CASCADE,
    CHECK (AccessLevel BETWEEN 1 AND 3)
);

-- Changed since the progress report: VerifiedOn is now ReviewedOn, and we
-- keep AdminID/ReviewedOn for rejected technicians too (not just verified),
-- so we know who rejected them. Pending technicians have neither.
CREATE TABLE TECHNICIAN (
    UserID              INT          PRIMARY KEY,
    VerificationStatus  VARCHAR(10)  NOT NULL DEFAULT 'Pending',
    IsAvailable         BOOLEAN      NOT NULL DEFAULT FALSE,
    YearsExperience     INT          NOT NULL DEFAULT 0,
    AdminID             INT          NULL,        -- who approved/rejected them
    ReviewedOn          DATE         NULL,        -- when
    RejectionNote       VARCHAR(255) NULL,        -- reason, only if rejected
    CurrentZone         CHAR(3)      NULL,        -- where they are right now, optional
    LocationUpdatedAt   DATETIME     NULL,
    FOREIGN KEY (UserID)      REFERENCES USER(UserID)          ON DELETE CASCADE,
    FOREIGN KEY (AdminID)     REFERENCES ADMINISTRATOR(UserID),
    FOREIGN KEY (CurrentZone) REFERENCES ZONE(ZoneCode)        ON DELETE SET NULL,
    CHECK (VerificationStatus IN ('Pending', 'Verified', 'Rejected')),
    CHECK (YearsExperience >= 0),
    -- pending has no reviewer yet, verified/rejected must have one
    CHECK (
        (VerificationStatus = 'Pending'  AND AdminID IS NULL     AND ReviewedOn IS NULL)
     OR (VerificationStatus <> 'Pending' AND AdminID IS NOT NULL AND ReviewedOn IS NOT NULL)
    ),
    -- the note is only for rejected technicians
    CHECK (
        (VerificationStatus = 'Rejected'  AND RejectionNote IS NOT NULL)
     OR (VerificationStatus <> 'Rejected' AND RejectionNote IS NULL)
    )
);

-- Independent vs carrier technicians (the triggers stop someone being both)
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
    UNIQUE (CarrierName, EmployeeNo)      -- same employee number can exist at two carriers
);

-- Addresses are a weak entity under CUSTOMER, numbered 1, 2, 3 for each
-- customer. ZoneCode has to match the start of the postal code.
CREATE TABLE ADDRESS (
    CustomerID  INT          NOT NULL,
    AddressNo   INT          NOT NULL,
    Street      VARCHAR(100) NOT NULL,
    Unit        VARCHAR(10)  NULL,
    City        VARCHAR(50)  NOT NULL,
    Province    CHAR(2)      NOT NULL,
    PostalCode  CHAR(7)      NOT NULL,           -- stored like 'T2N 1N4'
    ZoneCode    CHAR(3)      NOT NULL,
    PRIMARY KEY (CustomerID, AddressNo),
    FOREIGN KEY (CustomerID) REFERENCES CUSTOMER(UserID) ON DELETE CASCADE,
    FOREIGN KEY (ZoneCode)   REFERENCES ZONE(ZoneCode),
    CHECK (ZoneCode = LEFT(PostalCode, 3))
);

-- Problem categories and skills (admins manage these)
CREATE TABLE CATEGORY (
    CategoryID   INT AUTO_INCREMENT PRIMARY KEY,
    Name         VARCHAR(50)  NOT NULL UNIQUE,
    Description  VARCHAR(255) NULL,
    TypicalSide  VARCHAR(10)  NULL,               -- customer or provider side usually, NULL if it varies
    CHECK (TypicalSide IN ('Customer', 'Provider'))
);

CREATE TABLE SKILL (
    SkillID      INT AUTO_INCREMENT PRIMARY KEY,
    SkillName    VARCHAR(50)  NOT NULL UNIQUE,
    Description  VARCHAR(255) NULL
);

-- M:N tables

-- skills needed for each category
CREATE TABLE REQUIRES (
    CategoryID  INT NOT NULL,
    SkillID     INT NOT NULL,
    PRIMARY KEY (CategoryID, SkillID),
    FOREIGN KEY (CategoryID) REFERENCES CATEGORY(CategoryID) ON DELETE CASCADE,
    FOREIGN KEY (SkillID)    REFERENCES SKILL(SkillID)       ON DELETE CASCADE
);

-- skills each technician has
CREATE TABLE HAS_SKILL (
    TechnicianID  INT  NOT NULL,
    SkillID       INT  NOT NULL,
    CertifiedOn   DATE NULL,
    PRIMARY KEY (TechnicianID, SkillID),
    FOREIGN KEY (TechnicianID) REFERENCES TECHNICIAN(UserID) ON DELETE CASCADE,
    FOREIGN KEY (SkillID)      REFERENCES SKILL(SkillID)     ON DELETE CASCADE
);

-- zones each technician covers
CREATE TABLE SERVES (
    TechnicianID  INT     NOT NULL,
    ZoneCode      CHAR(3) NOT NULL,
    PRIMARY KEY (TechnicianID, ZoneCode),
    FOREIGN KEY (TechnicianID) REFERENCES TECHNICIAN(UserID) ON DELETE CASCADE,
    FOREIGN KEY (ZoneCode)     REFERENCES ZONE(ZoneCode)     ON DELETE CASCADE
);

-- A customer's request. Using (CustomerID, AddressNo) as the address FK
-- means a request can only use the customer's own address.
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

-- technicians who got sent each request
CREATE TABLE NOTIFIED (
    RequestID     INT      NOT NULL,
    TechnicianID  INT      NOT NULL,
    NotifiedAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (RequestID, TechnicianID),
    FOREIGN KEY (RequestID)    REFERENCES SERVICE_REQUEST(RequestID) ON DELETE CASCADE,
    FOREIGN KEY (TechnicianID) REFERENCES TECHNICIAN(UserID)         ON DELETE CASCADE
);

-- Changed since the progress report: the old key (AdminID, RequestID) meant
-- an admin could only act on a request once. Now every action has its own
-- InterventionID, e.g. reassign and then cancel later. Reassigns also save
-- which technician the job moved from and to.
CREATE TABLE INTERVENES (
    InterventionID  INT AUTO_INCREMENT PRIMARY KEY,
    AdminID         INT         NOT NULL,
    RequestID       INT         NOT NULL,
    ActionType      VARCHAR(10) NOT NULL,
    ActionTime      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FromTechID      INT         NULL,             -- only for reassigns
    ToTechID        INT         NULL,             -- only for reassigns
    FOREIGN KEY (AdminID)    REFERENCES ADMINISTRATOR(UserID)     ON DELETE CASCADE,
    FOREIGN KEY (RequestID)  REFERENCES SERVICE_REQUEST(RequestID) ON DELETE CASCADE,
    FOREIGN KEY (FromTechID) REFERENCES TECHNICIAN(UserID),
    FOREIGN KEY (ToTechID)   REFERENCES TECHNICIAN(UserID),
    CHECK (ActionType IN ('Reassign', 'Cancel'))
);

-- A job is made when a technician claims a request (one per request)
CREATE TABLE JOB (
    JobID         INT AUTO_INCREMENT PRIMARY KEY,
    AcceptedAt    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FaultSide     VARCHAR(10) NULL,
    Price         DECIMAL(8,2) NULL,              -- filled in when the tech marks it Completed
    RequestID     INT         NOT NULL UNIQUE,    -- unique so a request only gets one job
    TechnicianID  INT         NOT NULL,
    FOREIGN KEY (RequestID)    REFERENCES SERVICE_REQUEST(RequestID),
    FOREIGN KEY (TechnicianID) REFERENCES TECHNICIAN(UserID),
    CHECK (FaultSide IN ('Customer', 'Provider')),
    CHECK (Price >= 0)
);

-- updates on a job (En route, In progress, Completed), numbered per job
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

-- one review per job
CREATE TABLE REVIEW (
    ReviewID    INT AUTO_INCREMENT PRIMARY KEY,
    Rating      INT          NOT NULL,
    Comment     VARCHAR(500) NULL,
    ReviewDate  DATE         NOT NULL DEFAULT (CURRENT_DATE),
    JobID       INT          NOT NULL UNIQUE,
    FOREIGN KEY (JobID) REFERENCES JOB(JobID),
    CHECK (Rating BETWEEN 1 AND 5)
);

-- one payment per job. We only record it, no real payment happens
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

-- AvgRating is derived, so it's a view instead of a stored column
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
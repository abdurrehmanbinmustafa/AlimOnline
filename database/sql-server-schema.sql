USE [alimNext];
GO

SET NOCOUNT ON;
GO 

IF OBJECT_ID(N'dbo.reviews', N'U') IS NOT NULL
    DROP TABLE dbo.reviews;
GO

IF OBJECT_ID(N'dbo.appointments', N'U') IS NOT NULL
    DROP TABLE dbo.appointments;
GO

IF OBJECT_ID(N'dbo.service_requests', N'U') IS NOT NULL
    DROP TABLE dbo.service_requests;
GO

IF OBJECT_ID(N'dbo.alim_availability', N'U') IS NOT NULL
    DROP TABLE dbo.alim_availability;
GO

IF OBJECT_ID(N'dbo.alim_languages', N'U') IS NOT NULL
    DROP TABLE dbo.alim_languages;
GO

IF OBJECT_ID(N'dbo.alim_services', N'U') IS NOT NULL
    DROP TABLE dbo.alim_services;
GO

IF OBJECT_ID(N'dbo.services', N'U') IS NOT NULL
    DROP TABLE dbo.services;
GO

IF OBJECT_ID(N'dbo.alim_profiles', N'U') IS NOT NULL
    DROP TABLE dbo.alim_profiles;
GO

IF OBJECT_ID(N'dbo.users', N'U') IS NOT NULL
    DROP TABLE dbo.users;
GO


/* =========================================================
   2. USERS
   ========================================================= */

CREATE TABLE dbo.users
(
    id INT IDENTITY(1,1) NOT NULL,

    role NVARCHAR(20) NOT NULL,

    full_name NVARCHAR(200) NOT NULL,

    email NVARCHAR(255) NOT NULL,

    password_hash VARBINARY(MAX) NOT NULL,

    phone NVARCHAR(30) NULL,

    avatar_url NVARCHAR(MAX) NULL,

    age INT NULL,

    gender NVARCHAR(20) NULL,

    city NVARCHAR(100) NULL,

    fiqh NVARCHAR(50) NULL,

    show_phone_to_customers BIT NOT NULL CONSTRAINT DF_users_show_phone DEFAULT (1),
    show_email_to_customers BIT NOT NULL CONSTRAINT DF_users_show_email DEFAULT (1),
    show_exact_location_to_customers BIT NOT NULL CONSTRAINT DF_users_show_exact_location DEFAULT (0),
    notify_service_updates BIT NOT NULL CONSTRAINT DF_users_notify_service DEFAULT (1),
    notify_delegations BIT NOT NULL CONSTRAINT DF_users_notify_delegations DEFAULT (1),
    notify_quran_updates BIT NOT NULL CONSTRAINT DF_users_notify_quran DEFAULT (1),
    notify_reviews BIT NOT NULL CONSTRAINT DF_users_notify_reviews DEFAULT (1),
    notify_reminders BIT NOT NULL CONSTRAINT DF_users_notify_reminders DEFAULT (1),

    is_active BIT NOT NULL
        CONSTRAINT DF_users_is_active DEFAULT (1),

    created_at DATETIME2 NOT NULL
        CONSTRAINT DF_users_created_at DEFAULT (SYSUTCDATETIME()),

    updated_at DATETIME2 NULL,

    request_group_id UNIQUEIDENTIFIER NULL,

    CONSTRAINT PK_users
        PRIMARY KEY (id),

    CONSTRAINT UX_users_email
        UNIQUE (email),

    CONSTRAINT CK_users_role
        CHECK (role IN ('customer', 'alim', 'admin'))
);
GO


/* =========================================================
   3. ALIM PROFILES
   One Alim profile belongs to one user
   ========================================================= */

CREATE TABLE dbo.alim_profiles
(
    user_id INT NOT NULL,

    bio NVARCHAR(MAX) NULL,

    experience_years INT NULL,

    qualification NVARCHAR(255) NULL,

    area NVARCHAR(255) NULL,

    coverage_cities NVARCHAR(1000) NULL,

    latitude DECIMAL(10,7) NULL,

    longitude DECIMAL(10,7) NULL,

    search_radius_km DECIMAL(6,2) NOT NULL
        CONSTRAINT DF_alim_profiles_search_radius_km DEFAULT (25),

    booking_buffer_minutes INT NOT NULL CONSTRAINT DF_alim_profiles_buffer DEFAULT (0),

    travel_fee_per_km DECIMAL(10,2) NOT NULL CONSTRAINT DF_alim_profiles_travel_fee DEFAULT (0),

    fajr_time TIME NULL,
    fajr_end_time TIME NULL,
    dhuhr_time TIME NULL,
    dhuhr_end_time TIME NULL,
    jummah_time TIME NULL,
    jummah_end_time TIME NULL,
    asr_time TIME NULL,
    asr_end_time TIME NULL,
    maghrib_time TIME NULL,
    maghrib_end_time TIME NULL,
    isha_time TIME NULL,
    isha_end_time TIME NULL,

    is_available BIT NOT NULL CONSTRAINT DF_alim_profiles_is_available DEFAULT (1),
    weekend_off BIT NOT NULL CONSTRAINT DF_alim_profiles_weekend_off DEFAULT (0),

    rating_avg DECIMAL(3,2) NOT NULL
        CONSTRAINT DF_alim_profiles_rating_avg DEFAULT (0),

    rating_count INT NOT NULL
        CONSTRAINT DF_alim_profiles_rating_count DEFAULT (0),

    created_at DATETIME2 NOT NULL
        CONSTRAINT DF_alim_profiles_created_at DEFAULT (SYSUTCDATETIME()),

    updated_at DATETIME2 NULL,

    CONSTRAINT PK_alim_profiles
        PRIMARY KEY (user_id),

    CONSTRAINT FK_alim_profiles_users
        FOREIGN KEY (user_id)
        REFERENCES dbo.users(id)
        ON DELETE CASCADE,

    CONSTRAINT CK_alim_profiles_experience
        CHECK (experience_years IS NULL OR experience_years >= 0),

    CONSTRAINT CK_alim_profiles_rating_avg
        CHECK (rating_avg >= 0 AND rating_avg <= 5),

    CONSTRAINT CK_alim_profiles_rating_count
        CHECK (rating_count >= 0),

    CONSTRAINT CK_alim_profiles_search_radius
        CHECK (search_radius_km > 0 AND search_radius_km <= 500)
);
GO


/* =========================================================
   4. SERVICES
   ========================================================= */

CREATE TABLE dbo.services
(
    id INT IDENTITY(1,1) NOT NULL,

    name NVARCHAR(200) NOT NULL,

    description NVARCHAR(MAX) NULL,

    duration_minutes INT NULL,

    price DECIMAL(10,2) NULL,

    is_active BIT NOT NULL
        CONSTRAINT DF_services_is_active DEFAULT (1),

    created_at DATETIME2 NOT NULL
        CONSTRAINT DF_services_created_at DEFAULT (SYSUTCDATETIME()),

    updated_at DATETIME2 NULL,

    CONSTRAINT PK_services
        PRIMARY KEY (id),

    CONSTRAINT CK_services_duration
        CHECK (
            duration_minutes IS NULL
            OR duration_minutes > 0
        ),

    CONSTRAINT CK_services_price
        CHECK (
            price IS NULL
            OR price >= 0
        )
);
GO


CREATE INDEX IX_services_name
ON dbo.services(name);
GO


/* =========================================================
   5. ALIM SERVICES
   Many-to-many relationship:
   Alim <-> Services
   ========================================================= */

CREATE TABLE dbo.alim_services
(
    alim_user_id INT NOT NULL,

    service_id INT NOT NULL,

    price_override DECIMAL(10,2) NULL,

    CONSTRAINT PK_alim_services
        PRIMARY KEY (alim_user_id, service_id),

    CONSTRAINT FK_alim_services_alim
        FOREIGN KEY (alim_user_id)
        REFERENCES dbo.users(id)
        ON DELETE CASCADE,

    CONSTRAINT FK_alim_services_service
        FOREIGN KEY (service_id)
        REFERENCES dbo.services(id)
        ON DELETE CASCADE,

    CONSTRAINT CK_alim_services_price
        CHECK (
            price_override IS NULL
            OR price_override >= 0
        )
);
GO


/* =========================================================
   6. ALIM LANGUAGES
   One Alim can have multiple languages
   ========================================================= */

CREATE TABLE dbo.alim_languages
(
    alim_user_id INT NOT NULL,

    language NVARCHAR(100) NOT NULL,

    CONSTRAINT PK_alim_languages
        PRIMARY KEY (alim_user_id, language),

    CONSTRAINT FK_alim_languages_alim
        FOREIGN KEY (alim_user_id)
        REFERENCES dbo.users(id)
        ON DELETE CASCADE
);
GO


/* =========================================================
   7. ALIM AVAILABILITY
   Supports recurring and specific availability
   ========================================================= */

CREATE TABLE dbo.alim_availability
(
    id INT IDENTITY(1,1) NOT NULL,

    alim_user_id INT NOT NULL,

    is_recurring BIT NOT NULL
        CONSTRAINT DF_alim_availability_is_recurring DEFAULT (0),

    weekday TINYINT NULL,

    start_time TIME NULL,

    end_time TIME NULL,

    start_datetime DATETIME2 NULL,

    end_datetime DATETIME2 NULL,

    is_booked BIT NOT NULL
        CONSTRAINT DF_alim_availability_is_booked DEFAULT (0),

    created_at DATETIME2 NOT NULL
        CONSTRAINT DF_alim_availability_created_at DEFAULT (SYSUTCDATETIME()),

    CONSTRAINT PK_alim_availability
        PRIMARY KEY (id),

    CONSTRAINT FK_alim_availability_alim
        FOREIGN KEY (alim_user_id)
        REFERENCES dbo.users(id)
        ON DELETE CASCADE,

    CONSTRAINT CK_alim_availability_weekday
        CHECK (
            weekday IS NULL
            OR weekday BETWEEN 0 AND 6
        ),

    CONSTRAINT CK_alim_availability_time
        CHECK (
            start_time IS NULL
            OR end_time IS NULL
            OR start_time < end_time
            OR (start_time >= '23:00:00' AND end_time = '00:00:00')
        ),

    CONSTRAINT CK_alim_availability_datetime
        CHECK (
            start_datetime IS NULL
            OR end_datetime IS NULL
            OR start_datetime < end_datetime
        )
);
GO


CREATE INDEX IX_alim_availability_user
ON dbo.alim_availability(alim_user_id);
GO


/* =========================================================
   8. SERVICE REQUESTS
   ========================================================= */

CREATE TABLE dbo.service_requests
(
    id INT IDENTITY(1,1) NOT NULL,

    customer_id INT NOT NULL,

    alim_id INT NULL,

    service_id INT NULL,

    fiqh NVARCHAR(50) NULL,

    location NVARCHAR(255) NULL,

    latitude DECIMAL(10,7) NULL,

    longitude DECIMAL(10,7) NULL,

    request_date DATE NULL,

    request_time TIME NULL,

    status NVARCHAR(20) NOT NULL
        CONSTRAINT DF_service_requests_status DEFAULT ('pending'),

    notes NVARCHAR(MAX) NULL,

    created_at DATETIME2 NOT NULL
        CONSTRAINT DF_service_requests_created_at DEFAULT (SYSUTCDATETIME()),

    updated_at DATETIME2 NULL,

    CONSTRAINT PK_service_requests
        PRIMARY KEY (id),

    CONSTRAINT FK_service_requests_customer
        FOREIGN KEY (customer_id)
        REFERENCES dbo.users(id)
        ON DELETE NO ACTION,

    CONSTRAINT FK_service_requests_alim
        FOREIGN KEY (alim_id)
        REFERENCES dbo.users(id)
        ON DELETE SET NULL,

    CONSTRAINT FK_service_requests_service
        FOREIGN KEY (service_id)
        REFERENCES dbo.services(id)
        ON DELETE SET NULL,

    CONSTRAINT CK_service_requests_status
        CHECK (
            status IN (
                'pending',
                'accepted',
                'confirmed',
                'completed',
                'cancelled',
                'rejected',
                'failed',
                'unavailable'
            )
        ),

    CONSTRAINT CK_service_requests_latitude
        CHECK (
            latitude IS NULL
            OR latitude BETWEEN -90 AND 90
        ),

    CONSTRAINT CK_service_requests_longitude
        CHECK (
            longitude IS NULL
            OR longitude BETWEEN -180 AND 180
        )
);
GO


CREATE INDEX IX_service_requests_customer
ON dbo.service_requests(customer_id);
GO

CREATE INDEX IX_service_requests_alim
ON dbo.service_requests(alim_id);
GO

CREATE INDEX IX_service_requests_service
ON dbo.service_requests(service_id);
GO

CREATE INDEX IX_service_requests_status
ON dbo.service_requests(status);
GO


/* =========================================================
   9. APPOINTMENTS
   ========================================================= */

CREATE TABLE dbo.appointments
(
    id INT IDENTITY(1,1) NOT NULL,

    service_request_id INT NOT NULL,

    scheduled_at DATETIME2 NOT NULL,

    duration_minutes INT NULL,

    status NVARCHAR(20) NOT NULL
        CONSTRAINT DF_appointments_status DEFAULT ('scheduled'),

    alim_feedback_skipped BIT NOT NULL
        CONSTRAINT DF_appointments_alim_feedback_skipped DEFAULT (0),

    created_at DATETIME2 NOT NULL
        CONSTRAINT DF_appointments_created_at DEFAULT (SYSUTCDATETIME()),

    updated_at DATETIME2 NULL,

    CONSTRAINT PK_appointments
        PRIMARY KEY (id),

    CONSTRAINT FK_appointments_service_request
        FOREIGN KEY (service_request_id)
        REFERENCES dbo.service_requests(id)
        ON DELETE CASCADE,

    CONSTRAINT CK_appointments_duration
        CHECK (
            duration_minutes IS NULL
            OR duration_minutes > 0
        ),

    CONSTRAINT CK_appointments_status
        CHECK (
            status IN (
                'scheduled',
                'completed',
                'cancelled',
                'no_show',
                'rescheduled'
            )
        )
);
GO


CREATE INDEX IX_appointments_service_request
ON dbo.appointments(service_request_id);
GO

CREATE INDEX IX_appointments_scheduled_at
ON dbo.appointments(scheduled_at);
GO


/* =========================================================
   10. REVIEWS
   ========================================================= */

CREATE TABLE dbo.reviews
(
    id INT IDENTITY(1,1) NOT NULL,

    appointment_id INT NULL,

    reviewer_id INT NULL,

    reviewee_id INT NOT NULL,

    rating TINYINT NOT NULL,

    comment NVARCHAR(MAX) NULL,

    created_at DATETIME2 NOT NULL
        CONSTRAINT DF_reviews_created_at DEFAULT (SYSUTCDATETIME()),

    CONSTRAINT PK_reviews
        PRIMARY KEY (id),

    CONSTRAINT FK_reviews_reviewer
        FOREIGN KEY (reviewer_id)
        REFERENCES dbo.users(id)
        ON DELETE NO ACTION,

    CONSTRAINT FK_reviews_appointment
        FOREIGN KEY (appointment_id)
        REFERENCES dbo.appointments(id)
        ON DELETE NO ACTION,

    CONSTRAINT FK_reviews_reviewee
        FOREIGN KEY (reviewee_id)
        REFERENCES dbo.users(id)
        ON DELETE NO ACTION,

    CONSTRAINT CK_reviews_rating
        CHECK (rating BETWEEN 1 AND 5)
);
GO


CREATE INDEX IX_reviews_reviewee
ON dbo.reviews(reviewee_id);
GO

CREATE INDEX IX_reviews_reviewer
ON dbo.reviews(reviewer_id);
GO

CREATE INDEX IX_reviews_appointment
ON dbo.reviews(appointment_id);
GO


/* =========================================================
   FINAL VERIFICATION
   ========================================================= */

SELECT
    TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'dbo'
  AND TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_NAME;
GO

select * from dbo.users;
IF COL_LENGTH('dbo.users', 'referral_code') IS NULL ALTER TABLE dbo.users ADD referral_code NVARCHAR(32) NULL;
IF COL_LENGTH('dbo.users', 'referred_by_user_id') IS NULL ALTER TABLE dbo.users ADD referred_by_user_id INT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_users_referral_code' AND object_id = OBJECT_ID('dbo.users'))
    CREATE UNIQUE INDEX UX_users_referral_code ON dbo.users(referral_code) WHERE referral_code IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_users_referred_by_user_id' AND object_id = OBJECT_ID('dbo.users'))
    CREATE INDEX IX_users_referred_by_user_id ON dbo.users(referred_by_user_id);
IF COL_LENGTH('dbo.quran_enrollments', 'guardian_name') IS NULL ALTER TABLE dbo.quran_enrollments ADD guardian_name NVARCHAR(200) NULL;
IF COL_LENGTH('dbo.quran_enrollments', 'guardian_phone') IS NULL ALTER TABLE dbo.quran_enrollments ADD guardian_phone NVARCHAR(30) NULL;
IF COL_LENGTH('dbo.quran_enrollments', 'guardian_email') IS NULL ALTER TABLE dbo.quran_enrollments ADD guardian_email NVARCHAR(255) NULL;

IF OBJECT_ID('dbo.service_waitlist', 'U') IS NULL
CREATE TABLE dbo.service_waitlist (
    id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_service_waitlist PRIMARY KEY,
    customer_id INT NOT NULL,
    service_id INT NOT NULL,
    matched_alim_id INT NULL,
    fiqh NVARCHAR(50) NULL,
    location NVARCHAR(500) NULL,
    request_date DATE NULL,
    request_time TIME NULL,
    status NVARCHAR(20) NOT NULL CONSTRAINT DF_service_waitlist_status DEFAULT ('open'),
    created_at_utc DATETIME2 NOT NULL CONSTRAINT DF_service_waitlist_created DEFAULT (SYSUTCDATETIME()),
    closed_at_utc DATETIME2 NULL,
    CONSTRAINT FK_service_waitlist_customer FOREIGN KEY (customer_id) REFERENCES dbo.users(id),
    CONSTRAINT FK_service_waitlist_service FOREIGN KEY (service_id) REFERENCES dbo.services(id),
    CONSTRAINT FK_service_waitlist_matched_alim FOREIGN KEY (matched_alim_id) REFERENCES dbo.users(id)
);

IF OBJECT_ID('dbo.conversation_messages', 'U') IS NULL
CREATE TABLE dbo.conversation_messages (
    id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_conversation_messages PRIMARY KEY,
    service_request_id INT NOT NULL,
    sender_id INT NOT NULL,
    body NVARCHAR(4000) NOT NULL,
    created_at_utc DATETIME2 NOT NULL CONSTRAINT DF_conversation_messages_created DEFAULT (SYSUTCDATETIME()),
    read_at_utc DATETIME2 NULL,
    CONSTRAINT FK_conversation_messages_request FOREIGN KEY (service_request_id) REFERENCES dbo.service_requests(id) ON DELETE CASCADE,
    CONSTRAINT FK_conversation_messages_sender FOREIGN KEY (sender_id) REFERENCES dbo.users(id)
);

IF OBJECT_ID('dbo.support_tickets', 'U') IS NULL
CREATE TABLE dbo.support_tickets (
    id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_support_tickets PRIMARY KEY,
    created_by_user_id INT NOT NULL,
    service_request_id INT NULL,
    category NVARCHAR(50) NOT NULL,
    subject NVARCHAR(200) NOT NULL,
    description NVARCHAR(4000) NOT NULL,
    status NVARCHAR(30) NOT NULL CONSTRAINT DF_support_tickets_status DEFAULT ('Open'),
    created_at_utc DATETIME2 NOT NULL CONSTRAINT DF_support_tickets_created DEFAULT (SYSUTCDATETIME()),
    updated_at_utc DATETIME2 NOT NULL CONSTRAINT DF_support_tickets_updated DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT FK_support_tickets_user FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(id),
    CONSTRAINT FK_support_tickets_request FOREIGN KEY (service_request_id) REFERENCES dbo.service_requests(id) ON DELETE SET NULL
);

IF OBJECT_ID('dbo.alim_verification_documents', 'U') IS NULL
CREATE TABLE dbo.alim_verification_documents (
    id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_alim_verification_documents PRIMARY KEY,
    alim_id INT NOT NULL,
    document_type NVARCHAR(80) NOT NULL,
    file_name NVARCHAR(255) NOT NULL,
    content_type NVARCHAR(120) NOT NULL,
    content VARBINARY(MAX) NOT NULL,
    status NVARCHAR(30) NOT NULL CONSTRAINT DF_alim_verification_documents_status DEFAULT ('Pending review'),
    uploaded_at_utc DATETIME2 NOT NULL CONSTRAINT DF_alim_verification_documents_uploaded DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT FK_alim_verification_documents_user FOREIGN KEY (alim_id) REFERENCES dbo.users(id) ON DELETE CASCADE
);

-- Multi-child Quran tutoring: ek parent ke kai bache (naam/umar/gender),
-- enrollment per child, ek hi teacher ke paas kai bache ho sakte hain.
IF OBJECT_ID(N'dbo.quran_children', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_children
    (
        id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_quran_children PRIMARY KEY,
        parent_id INT NOT NULL,
        name NVARCHAR(200) NOT NULL,
        age INT NOT NULL,
        gender NVARCHAR(20) NOT NULL,
        is_active BIT NOT NULL CONSTRAINT DF_quran_children_is_active DEFAULT (1),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_quran_children_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NULL,
        CONSTRAINT FK_quran_children_parent FOREIGN KEY (parent_id) REFERENCES dbo.users(id)
    );
    CREATE INDEX IX_quran_children_parent_id ON dbo.quran_children(parent_id);
END;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'child_id') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD child_id INT NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'student_gender') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD student_gender NVARCHAR(20) NULL;

IF COL_LENGTH('dbo.quran_enrollments', 'course_types') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD course_types NVARCHAR(100) NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'custom_course') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD custom_course NVARCHAR(100) NULL;
IF COL_LENGTH('dbo.quran_lesson_sessions', 'lesson_note') IS NULL
    ALTER TABLE dbo.quran_lesson_sessions ADD lesson_note NVARCHAR(500) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_quran_enrollments_child' AND parent_object_id = OBJECT_ID('dbo.quran_enrollments'))
    ALTER TABLE dbo.quran_enrollments ADD CONSTRAINT FK_quran_enrollments_child
        FOREIGN KEY (child_id) REFERENCES dbo.quran_children(id);
GO
IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UX_quran_enrollments_student_teacher' AND parent_object_id = OBJECT_ID('dbo.quran_enrollments'))
    ALTER TABLE dbo.quran_enrollments DROP CONSTRAINT UX_quran_enrollments_student_teacher;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_quran_enrollments_student_teacher_child' AND object_id = OBJECT_ID('dbo.quran_enrollments'))
    CREATE UNIQUE INDEX UX_quran_enrollments_student_teacher_child
        ON dbo.quran_enrollments(student_id, teacher_id, child_id) WHERE child_id IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_quran_enrollments_student_teacher_nochild' AND object_id = OBJECT_ID('dbo.quran_enrollments'))
    CREATE UNIQUE INDEX UX_quran_enrollments_student_teacher_nochild
        ON dbo.quran_enrollments(student_id, teacher_id) WHERE child_id IS NULL;
GO
INSERT INTO dbo.quran_children (parent_id, name, age, gender, created_at)
SELECT DISTINCT e.student_id, LTRIM(RTRIM(e.student_name)),
       CASE WHEN e.student_age BETWEEN 3 AND 100 THEN e.student_age ELSE 7 END,
       CASE WHEN e.student_gender IN (N'Boy', N'Girl') THEN e.student_gender ELSE N'Boy' END,
       SYSUTCDATETIME()
FROM dbo.quran_enrollments e
WHERE e.child_id IS NULL
  AND e.student_name IS NOT NULL AND LTRIM(RTRIM(e.student_name)) <> N''
  AND NOT EXISTS (SELECT 1 FROM dbo.quran_children c
                  WHERE c.parent_id = e.student_id AND c.name = LTRIM(RTRIM(e.student_name)));
GO
UPDATE e SET e.child_id = c.id, e.student_gender = COALESCE(e.student_gender, c.gender)
FROM dbo.quran_enrollments e
JOIN dbo.quran_children c
  ON c.parent_id = e.student_id AND c.name = LTRIM(RTRIM(e.student_name))
WHERE e.child_id IS NULL AND e.student_name IS NOT NULL;
GO

IF OBJECT_ID(N'dbo.quran_children', N'U') IS NOT NULL AND COL_LENGTH('dbo.quran_children', 'is_active') IS NULL
    ALTER TABLE dbo.quran_children ADD is_active BIT NOT NULL CONSTRAINT DF_quran_children_is_active DEFAULT (1);

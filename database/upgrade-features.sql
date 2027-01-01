IF COL_LENGTH(N'dbo.users', N'gender') IS NULL
    ALTER TABLE dbo.users ADD gender NVARCHAR(20) NULL;
USE [alimNext];
GO

IF COL_LENGTH(N'dbo.users', N'avatar_url') IS NULL
    ALTER TABLE dbo.users ADD avatar_url NVARCHAR(MAX) NULL;
GO

-- Verified Quran content tables. No Quran text is seeded here.
IF OBJECT_ID(N'dbo.quran_dataset_sources', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_dataset_sources
    (
        id INT IDENTITY(1,1) NOT NULL,
        source_name NVARCHAR(255) NOT NULL,
        license_name NVARCHAR(255) NOT NULL,
        license_url NVARCHAR(1000) NOT NULL,
        version NVARCHAR(100) NOT NULL,
        sha256 CHAR(64) NOT NULL,
        copyright_notice NVARCHAR(MAX) NULL,
        imported_at DATETIME2 NOT NULL CONSTRAINT DF_quran_dataset_sources_imported_at DEFAULT (SYSUTCDATETIME()),
        is_verified BIT NOT NULL,
        CONSTRAINT PK_quran_dataset_sources PRIMARY KEY (id),
        CONSTRAINT UX_quran_dataset_sources_version UNIQUE (source_name, version, sha256),
        CONSTRAINT CK_quran_dataset_sources_verified CHECK (is_verified = 1)
    );
END;
GO

IF COL_LENGTH(N'dbo.quran_dataset_sources', N'copyright_notice') IS NULL
    ALTER TABLE dbo.quran_dataset_sources ADD copyright_notice NVARCHAR(MAX) NULL;
GO

IF OBJECT_ID(N'dbo.quran_surahs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_surahs
    (
        surah_number TINYINT NOT NULL,
        source_id INT NOT NULL,
        arabic_name NVARCHAR(255) NOT NULL,
        transliteration NVARCHAR(255) NOT NULL,
        english_name NVARCHAR(255) NOT NULL,
        ayah_count SMALLINT NOT NULL,
        CONSTRAINT PK_quran_surahs PRIMARY KEY (surah_number),
        CONSTRAINT FK_quran_surahs_source FOREIGN KEY (source_id) REFERENCES dbo.quran_dataset_sources(id) ON DELETE NO ACTION,
        CONSTRAINT CK_quran_surahs_number CHECK (surah_number BETWEEN 1 AND 114),
        CONSTRAINT CK_quran_surahs_ayah_count CHECK (ayah_count > 0)
    );
END;
GO

IF OBJECT_ID(N'dbo.quran_ayahs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_ayahs
    (
        surah_number TINYINT NOT NULL,
        ayah_number SMALLINT NOT NULL,
        arabic_text NVARCHAR(MAX) NOT NULL,
        urdu_translation NVARCHAR(MAX) NOT NULL,
        CONSTRAINT PK_quran_ayahs PRIMARY KEY (surah_number, ayah_number),
        CONSTRAINT FK_quran_ayahs_surah FOREIGN KEY (surah_number) REFERENCES dbo.quran_surahs(surah_number) ON DELETE CASCADE,
        CONSTRAINT CK_quran_ayahs_number CHECK (ayah_number > 0),
        CONSTRAINT CK_quran_ayahs_text CHECK (DATALENGTH(arabic_text) > 0 AND DATALENGTH(urdu_translation) > 0)
    );
END;
GO

IF OBJECT_ID(N'dbo.quran_rukus', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_rukus
    (
        ruku_number SMALLINT NOT NULL,
        source_id INT NOT NULL,
        surah_number TINYINT NOT NULL,
        start_ayah SMALLINT NOT NULL,
        end_ayah SMALLINT NOT NULL,
        CONSTRAINT PK_quran_rukus PRIMARY KEY (source_id, surah_number, ruku_number),
        CONSTRAINT FK_quran_rukus_source FOREIGN KEY (source_id) REFERENCES dbo.quran_dataset_sources(id) ON DELETE NO ACTION,
        CONSTRAINT FK_quran_rukus_surah FOREIGN KEY (surah_number) REFERENCES dbo.quran_surahs(surah_number) ON DELETE CASCADE,
        CONSTRAINT CK_quran_rukus_range CHECK (ruku_number > 0 AND start_ayah > 0 AND end_ayah >= start_ayah)
    );
    CREATE INDEX IX_quran_rukus_source_surah ON dbo.quran_rukus(source_id, surah_number, ruku_number);
END;
GO

IF OBJECT_ID(N'dbo.quran_juzs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_juzs
    (
        juz_number TINYINT NOT NULL,
        source_id INT NOT NULL,
        surah_number TINYINT NOT NULL,
        start_ayah SMALLINT NOT NULL,
        CONSTRAINT PK_quran_juzs PRIMARY KEY (source_id, juz_number),
        CONSTRAINT FK_quran_juzs_source FOREIGN KEY (source_id) REFERENCES dbo.quran_dataset_sources(id) ON DELETE NO ACTION,
        CONSTRAINT FK_quran_juzs_surah FOREIGN KEY (surah_number) REFERENCES dbo.quran_surahs(surah_number) ON DELETE CASCADE,
        CONSTRAINT CK_quran_juzs_range CHECK (juz_number BETWEEN 1 AND 30 AND start_ayah > 0)
    );
    CREATE INDEX IX_quran_juzs_source_surah ON dbo.quran_juzs(source_id, surah_number, juz_number);
END;
GO

-- Existing imports used Quran-wide numbering. Reset Ruku numbers inside each Surah.
IF EXISTS
(
    SELECT 1
    FROM sys.key_constraints pk
    INNER JOIN sys.index_columns ic ON ic.object_id = pk.parent_object_id AND ic.index_id = pk.unique_index_id AND ic.key_ordinal > 0
    INNER JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE pk.parent_object_id = OBJECT_ID(N'dbo.quran_rukus') AND pk.type = 'PK'
    GROUP BY pk.name
    HAVING COUNT(*) = 1 AND MAX(c.name) = N'ruku_number'
)
BEGIN
    ALTER TABLE dbo.quran_rukus DROP CONSTRAINT PK_quran_rukus;
    WITH LocalRukuNumbers AS
    (
        SELECT ruku_number, ROW_NUMBER() OVER (PARTITION BY source_id, surah_number ORDER BY start_ayah, ruku_number) AS local_number
        FROM dbo.quran_rukus
    )
    UPDATE r SET ruku_number = local_numbers.local_number
    FROM dbo.quran_rukus r
    INNER JOIN LocalRukuNumbers local_numbers ON local_numbers.ruku_number = r.ruku_number;
    ALTER TABLE dbo.quran_rukus ADD CONSTRAINT PK_quran_rukus PRIMARY KEY (source_id, surah_number, ruku_number);
END;
GO

SET NOCOUNT ON;
GO

-- Fiqh choices are maintained by the shared frontend catalog, so the database must allow new fiqh labels.
DECLARE @fiqhConstraintSchema sysname;
DECLARE @fiqhConstraintTable sysname;
DECLARE @fiqhConstraintName sysname;
DECLARE @dropFiqhConstraintSql nvarchar(max);
DECLARE fiqh_constraints CURSOR LOCAL FAST_FORWARD FOR
    SELECT schema_info.name, table_info.name, check_info.name
    FROM sys.check_constraints AS check_info
    INNER JOIN sys.tables AS table_info ON table_info.object_id = check_info.parent_object_id
    INNER JOIN sys.schemas AS schema_info ON schema_info.schema_id = table_info.schema_id
    WHERE table_info.name IN (N'users', N'service_requests')
      AND check_info.definition LIKE N'%fiqh%';

OPEN fiqh_constraints;
FETCH NEXT FROM fiqh_constraints INTO @fiqhConstraintSchema, @fiqhConstraintTable, @fiqhConstraintName;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @dropFiqhConstraintSql = N'ALTER TABLE ' + QUOTENAME(@fiqhConstraintSchema) + N'.' + QUOTENAME(@fiqhConstraintTable)
        + N' DROP CONSTRAINT ' + QUOTENAME(@fiqhConstraintName) + N';';
    EXEC sys.sp_executesql @dropFiqhConstraintSql;
    FETCH NEXT FROM fiqh_constraints INTO @fiqhConstraintSchema, @fiqhConstraintTable, @fiqhConstraintName;
END;
CLOSE fiqh_constraints;
DEALLOCATE fiqh_constraints;
GO

-- Keep the database columns wide enough for longer school-of-thought names such as Ahl-e-Hadith.
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.users') AND name = N'fiqh' AND max_length < 100)
    ALTER TABLE dbo.users ALTER COLUMN fiqh NVARCHAR(50) NULL;
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.service_requests') AND name = N'fiqh' AND max_length < 100)
    ALTER TABLE dbo.service_requests ALTER COLUMN fiqh NVARCHAR(50) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.services WHERE name = N'Aqiqah')
    INSERT INTO dbo.services (name, description, is_active) VALUES (N'Aqiqah', N'Aqiqah ceremony and related Islamic guidance', 1);
GO

IF COL_LENGTH('dbo.alim_profiles', 'area') IS NULL
    ALTER TABLE dbo.alim_profiles ADD area NVARCHAR(255) NULL;
GO
IF COL_LENGTH('dbo.alim_profiles', 'latitude') IS NULL
    ALTER TABLE dbo.alim_profiles ADD latitude DECIMAL(10,7) NULL;
GO
IF COL_LENGTH('dbo.alim_profiles', 'longitude') IS NULL
    ALTER TABLE dbo.alim_profiles ADD longitude DECIMAL(10,7) NULL;
GO
IF COL_LENGTH('dbo.alim_profiles', 'search_radius_km') IS NULL
BEGIN
    ALTER TABLE dbo.alim_profiles ADD search_radius_km DECIMAL(6,2) NOT NULL CONSTRAINT DF_alim_profiles_search_radius_km DEFAULT (25);
END
GO
IF COL_LENGTH('dbo.alim_profiles', 'fajr_time') IS NULL ALTER TABLE dbo.alim_profiles ADD fajr_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'dhuhr_time') IS NULL ALTER TABLE dbo.alim_profiles ADD dhuhr_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'asr_time') IS NULL ALTER TABLE dbo.alim_profiles ADD asr_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'maghrib_time') IS NULL ALTER TABLE dbo.alim_profiles ADD maghrib_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'isha_time') IS NULL ALTER TABLE dbo.alim_profiles ADD isha_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'fajr_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD fajr_end_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'dhuhr_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD dhuhr_end_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'jummah_time') IS NULL ALTER TABLE dbo.alim_profiles ADD jummah_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'jummah_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD jummah_end_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'asr_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD asr_end_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'maghrib_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD maghrib_end_time TIME NULL;
IF COL_LENGTH('dbo.alim_profiles', 'isha_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD isha_end_time TIME NULL;
GO
IF COL_LENGTH('dbo.alim_profiles', 'qualification') IS NULL
    ALTER TABLE dbo.alim_profiles ADD qualification NVARCHAR(255) NULL;
GO
IF COL_LENGTH('dbo.users', 'age') IS NULL
    ALTER TABLE dbo.users ADD age INT NULL;
GO

IF COL_LENGTH('dbo.service_requests', 'is_recurring') IS NULL
    ALTER TABLE dbo.service_requests ADD is_recurring BIT NOT NULL CONSTRAINT DF_service_requests_is_recurring DEFAULT (0);
GO
IF COL_LENGTH('dbo.service_requests', 'recurrence_type') IS NULL
    ALTER TABLE dbo.service_requests ADD recurrence_type NVARCHAR(20) NULL;
GO
IF COL_LENGTH('dbo.service_requests', 'recurrence_day') IS NULL
    ALTER TABLE dbo.service_requests ADD recurrence_day TINYINT NULL;
GO
IF COL_LENGTH('dbo.service_requests', 'recurrence_date') IS NULL
    ALTER TABLE dbo.service_requests ADD recurrence_date TINYINT NULL;
GO
IF COL_LENGTH('dbo.service_requests', 'start_date') IS NULL
    ALTER TABLE dbo.service_requests ADD start_date DATE NULL;
GO
IF COL_LENGTH('dbo.service_requests', 'end_date') IS NULL
    ALTER TABLE dbo.service_requests ADD end_date DATE NULL;
GO
IF COL_LENGTH('dbo.service_requests', 'parent_request_id') IS NULL
    ALTER TABLE dbo.service_requests ADD parent_request_id INT NULL;
GO
IF COL_LENGTH('dbo.service_requests', 'request_group_id') IS NULL
    ALTER TABLE dbo.service_requests ADD request_group_id UNIQUEIDENTIFIER NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_service_requests_request_group_id' AND object_id = OBJECT_ID('dbo.service_requests'))
    CREATE INDEX IX_service_requests_request_group_id ON dbo.service_requests(request_group_id);
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_service_requests_status' AND OBJECT_DEFINITION(object_id) NOT LIKE '%unavailable%')
BEGIN
    ALTER TABLE dbo.service_requests DROP CONSTRAINT CK_service_requests_status;
    ALTER TABLE dbo.service_requests ADD CONSTRAINT CK_service_requests_status
        CHECK (status IN ('pending', 'accepted', 'confirmed', 'completed', 'cancelled', 'rejected', 'failed', 'unavailable'));
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_service_requests_parent')
    ALTER TABLE dbo.service_requests ADD CONSTRAINT FK_service_requests_parent
        FOREIGN KEY (parent_request_id) REFERENCES dbo.service_requests(id) ON DELETE NO ACTION;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_service_requests_parent')
    CREATE INDEX IX_service_requests_parent ON dbo.service_requests(parent_request_id);
GO

IF OBJECT_ID(N'dbo.favorite_alims', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.favorite_alims
    (
        customer_id INT NOT NULL,
        alim_id INT NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_favorite_alims_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_favorite_alims PRIMARY KEY (customer_id, alim_id),
        CONSTRAINT FK_favorite_alims_customer FOREIGN KEY (customer_id) REFERENCES dbo.users(id) ON DELETE NO ACTION,
        CONSTRAINT FK_favorite_alims_alim FOREIGN KEY (alim_id) REFERENCES dbo.users(id) ON DELETE NO ACTION
    );
END;
GO

IF OBJECT_ID(N'dbo.quran_enrollments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_enrollments
    (
        id INT IDENTITY(1,1) NOT NULL,
        student_id INT NOT NULL,
        teacher_id INT NOT NULL,
        is_active BIT NOT NULL CONSTRAINT DF_quran_enrollments_is_active DEFAULT (1),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_quran_enrollments_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NULL,
        CONSTRAINT PK_quran_enrollments PRIMARY KEY (id),
        CONSTRAINT UX_quran_enrollments_student_teacher UNIQUE (student_id, teacher_id),
        CONSTRAINT FK_quran_enrollments_student FOREIGN KEY (student_id) REFERENCES dbo.users(id) ON DELETE NO ACTION,
        CONSTRAINT FK_quran_enrollments_teacher FOREIGN KEY (teacher_id) REFERENCES dbo.users(id) ON DELETE NO ACTION
    );
END;
GO

IF COL_LENGTH('dbo.quran_enrollments', 'status') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD status NVARCHAR(20) NOT NULL CONSTRAINT DF_quran_enrollments_status DEFAULT ('accepted');
GO
IF COL_LENGTH('dbo.quran_enrollments', 'course_types') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD course_types NVARCHAR(100) NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'custom_course') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD custom_course NVARCHAR(100) NULL;
IF COL_LENGTH('dbo.quran_lesson_sessions', 'lesson_note') IS NULL
    ALTER TABLE dbo.quran_lesson_sessions ADD lesson_note NVARCHAR(500) NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'student_age') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD student_age INT NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'location') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD location NVARCHAR(255) NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'latitude') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD latitude DECIMAL(10,7) NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'longitude') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD longitude DECIMAL(10,7) NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'notes') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD notes NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'requested_at') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD requested_at DATETIME2 NOT NULL CONSTRAINT DF_quran_enrollments_requested_at DEFAULT (SYSUTCDATETIME());
GO
IF COL_LENGTH('dbo.quran_enrollments', 'schedule_day') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD schedule_day TINYINT NULL;
GO
IF COL_LENGTH('dbo.quran_enrollments', 'schedule_time') IS NULL
    ALTER TABLE dbo.quran_enrollments ADD schedule_time TIME NULL;
GO

IF OBJECT_ID(N'dbo.quran_enrollment_schedule_days', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_enrollment_schedule_days
    (
        enrollment_id INT NOT NULL,
        day_of_week TINYINT NOT NULL,
        schedule_time TIME NULL,
        CONSTRAINT PK_quran_enrollment_schedule_days PRIMARY KEY (enrollment_id, day_of_week),
        CONSTRAINT CK_quran_enrollment_schedule_days_day CHECK (day_of_week BETWEEN 0 AND 6),
        CONSTRAINT FK_quran_enrollment_schedule_days_enrollment FOREIGN KEY (enrollment_id) REFERENCES dbo.quran_enrollments(id) ON DELETE CASCADE
    );
END;
GO
INSERT INTO dbo.quran_enrollment_schedule_days (enrollment_id, day_of_week, schedule_time)
SELECT e.id, e.schedule_day, e.schedule_time
FROM dbo.quran_enrollments e
WHERE e.schedule_day BETWEEN 0 AND 6
  AND NOT EXISTS (SELECT 1 FROM dbo.quran_enrollment_schedule_days d WHERE d.enrollment_id = e.id AND d.day_of_week = e.schedule_day);
GO

IF OBJECT_ID(N'dbo.quran_schedule_change_requests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_schedule_change_requests
    (
        id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_quran_schedule_change_requests PRIMARY KEY,
        enrollment_id INT NOT NULL,
        proposed_schedule_json NVARCHAR(MAX) NOT NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_quran_schedule_change_requests_status DEFAULT ('Pending'),
        requested_at DATETIME2 NOT NULL CONSTRAINT DF_quran_schedule_change_requests_requested_at DEFAULT (SYSUTCDATETIME()),
        responded_at DATETIME2 NULL,
        CONSTRAINT FK_quran_schedule_change_requests_enrollment FOREIGN KEY (enrollment_id) REFERENCES dbo.quran_enrollments(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX UX_quran_schedule_change_requests_pending ON dbo.quran_schedule_change_requests(enrollment_id) WHERE status = N'Pending';
END;
GO

IF OBJECT_ID(N'dbo.quran_ayah_progress', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_ayah_progress
    (
        enrollment_id INT NOT NULL,
        surah_number TINYINT NOT NULL,
        ayah_number SMALLINT NOT NULL,
        status NVARCHAR(20) NOT NULL,
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_quran_ayah_progress_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_quran_ayah_progress PRIMARY KEY (enrollment_id, surah_number, ayah_number),
        CONSTRAINT FK_quran_ayah_progress_enrollment FOREIGN KEY (enrollment_id) REFERENCES dbo.quran_enrollments(id) ON DELETE CASCADE,
        CONSTRAINT CK_quran_ayah_progress_status CHECK (status IN ('Completed', 'In Progress'))
    );
    CREATE INDEX IX_quran_ayah_progress_surah ON dbo.quran_ayah_progress(enrollment_id, surah_number, status);
END;
GO

IF OBJECT_ID(N'dbo.quran_lessons', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_lessons
    (
        id INT IDENTITY(1,1) NOT NULL,
        enrollment_id INT NOT NULL,
        student_id INT NOT NULL,
        teacher_id INT NOT NULL,
        lesson_title NVARCHAR(255) NOT NULL,
        lesson_type NVARCHAR(20) NOT NULL CONSTRAINT DF_quran_lessons_type DEFAULT ('Quran'),
        lesson_reference NVARCHAR(255) NULL,
        lesson_date DATE NOT NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_quran_lessons_status DEFAULT ('In Progress'),
        notes NVARCHAR(MAX) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_quran_lessons_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NULL,
        CONSTRAINT PK_quran_lessons PRIMARY KEY (id),
        CONSTRAINT FK_quran_lessons_enrollment FOREIGN KEY (enrollment_id) REFERENCES dbo.quran_enrollments(id) ON DELETE CASCADE
    );
END;
GO

-- Purane saved lesson ranges ko Ayah-level progress mein ek martaba preserve karte hain.
IF OBJECT_ID(N'dbo.quran_lessons', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.quran_ayah_progress', N'U') IS NOT NULL
BEGIN
    ;WITH ParsedLessons AS
    (
        SELECT l.enrollment_id, l.lesson_date, l.id,
            TRY_CONVERT(TINYINT, CASE WHEN p.colon_position > 0 THEN LEFT(l.lesson_reference, p.colon_position - 1) END) AS surah_number,
            TRY_CONVERT(SMALLINT, CASE WHEN p.colon_position > 0 AND p.dash_position > p.colon_position THEN SUBSTRING(l.lesson_reference, p.colon_position + 1, p.dash_position - p.colon_position - 1) END) AS start_ayah,
            TRY_CONVERT(SMALLINT, CASE WHEN p.dash_position > 0 THEN SUBSTRING(l.lesson_reference, p.dash_position + 1, 10) END) AS end_ayah,
            CASE WHEN LOWER(l.status) = N'completed' THEN N'Completed' ELSE N'In Progress' END AS progress_status
        FROM dbo.quran_lessons l
        CROSS APPLY (SELECT CHARINDEX(N':', COALESCE(l.lesson_reference, N'')) AS colon_position, CHARINDEX(N'-', COALESCE(l.lesson_reference, N'')) AS dash_position) p
        WHERE LOWER(l.status) IN (N'completed', N'in progress') AND l.lesson_type = N'Quran'
    ), AyahLessons AS
    (
        SELECT p.enrollment_id, p.surah_number, q.ayah_number, p.progress_status,
            ROW_NUMBER() OVER (PARTITION BY p.enrollment_id, p.surah_number, q.ayah_number ORDER BY p.lesson_date DESC, p.id DESC) AS latest_record
        FROM ParsedLessons p
        INNER JOIN dbo.quran_ayahs q ON q.surah_number = p.surah_number AND q.ayah_number BETWEEN p.start_ayah AND p.end_ayah
        INNER JOIN dbo.quran_enrollments e ON e.id = p.enrollment_id
        WHERE p.surah_number BETWEEN 1 AND 114 AND p.start_ayah > 0 AND p.end_ayah >= p.start_ayah
    )
    INSERT INTO dbo.quran_ayah_progress (enrollment_id, surah_number, ayah_number, status)
    SELECT a.enrollment_id, a.surah_number, a.ayah_number, a.progress_status
    FROM AyahLessons a
    WHERE a.latest_record = 1 AND NOT EXISTS
    (
        SELECT 1 FROM dbo.quran_ayah_progress saved
        WHERE saved.enrollment_id = a.enrollment_id AND saved.surah_number = a.surah_number AND saved.ayah_number = a.ayah_number
    );
END;
GO

IF OBJECT_ID(N'dbo.quran_attendance', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_attendance
    (
        id INT IDENTITY(1,1) NOT NULL,
        enrollment_id INT NOT NULL,
        student_id INT NOT NULL,
        teacher_id INT NOT NULL,
        lesson_id INT NULL,
        attendance_date DATE NOT NULL,
        status NVARCHAR(20) NOT NULL,
        notes NVARCHAR(MAX) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_quran_attendance_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_quran_attendance PRIMARY KEY (id),
        CONSTRAINT UX_quran_attendance_enrollment_date UNIQUE (enrollment_id, attendance_date),
        CONSTRAINT FK_quran_attendance_enrollment FOREIGN KEY (enrollment_id) REFERENCES dbo.quran_enrollments(id) ON DELETE CASCADE,
        CONSTRAINT FK_quran_attendance_lesson FOREIGN KEY (lesson_id) REFERENCES dbo.quran_lessons(id) ON DELETE NO ACTION
    );
END;
GO

IF OBJECT_ID(N'dbo.quran_lesson_sessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.quran_lesson_sessions
    (
        id INT IDENTITY(1,1) NOT NULL,
        enrollment_id INT NOT NULL,
        lesson_date DATE NOT NULL,
        surah_number TINYINT NOT NULL,
        start_ayah SMALLINT NOT NULL,
        end_ayah SMALLINT NOT NULL,
        progress_type NVARCHAR(20) NOT NULL,
        status NVARCHAR(20) NOT NULL,
        lesson_note NVARCHAR(500) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_quran_lesson_sessions_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_quran_lesson_sessions PRIMARY KEY (id),
        CONSTRAINT FK_quran_lesson_sessions_enrollment FOREIGN KEY (enrollment_id) REFERENCES dbo.quran_enrollments(id) ON DELETE CASCADE
    );
END;
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_users_role')
    ALTER TABLE dbo.users DROP CONSTRAINT CK_users_role;

-- Purane Quran Teacher accounts ko Alim account mein migrate karte hain.
-- Quran enrollment/lesson/attendance rows same user id ke saath preserve rehti hain.
DECLARE @MigratedQuranTeachers TABLE (user_id INT PRIMARY KEY);
INSERT INTO @MigratedQuranTeachers (user_id)
SELECT id FROM dbo.users WHERE role = 'quran_teacher';

UPDATE dbo.users SET role = 'alim' WHERE role = 'quran_teacher';

IF NOT EXISTS (SELECT 1 FROM dbo.services WHERE name = 'Quran Tutor')
    INSERT INTO dbo.services (name, description, is_active) VALUES ('Quran Tutor', 'In-person Quran and Qaida tutoring', 1);

INSERT INTO dbo.alim_profiles (user_id, bio, experience_years, rating_avg, rating_count, created_at)
SELECT u.id, NULL, NULL, 0, 0, SYSUTCDATETIME()
FROM dbo.users u
WHERE u.role = 'alim'
  AND NOT EXISTS (SELECT 1 FROM dbo.alim_profiles p WHERE p.user_id = u.id);

INSERT INTO dbo.alim_services (alim_user_id, service_id)
SELECT u.id, s.id
FROM dbo.users u
CROSS JOIN dbo.services s
INNER JOIN @MigratedQuranTeachers migrated ON migrated.user_id = u.id
WHERE u.role = 'alim' AND s.name = 'Quran Tutor' AND s.is_active = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.alim_services a WHERE a.alim_user_id = u.id AND a.service_id = s.id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_users_role')
    ALTER TABLE dbo.users ADD CONSTRAINT CK_users_role
        CHECK (role IN ('customer', 'alim', 'admin'));
GO
IF COL_LENGTH('dbo.users', 'reminder_24_hours_before') IS NULL
    ALTER TABLE dbo.users ADD reminder_24_hours_before BIT NOT NULL CONSTRAINT DF_users_reminder_24h DEFAULT (1);
IF COL_LENGTH('dbo.users', 'reminder_1_hour_before') IS NULL
    ALTER TABLE dbo.users ADD reminder_1_hour_before BIT NOT NULL CONSTRAINT DF_users_reminder_1h DEFAULT (1);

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

GO
IF COL_LENGTH('dbo.alim_profiles', 'is_available') IS NULL
    ALTER TABLE dbo.alim_profiles ADD is_available BIT NOT NULL CONSTRAINT DF_alim_profiles_is_available DEFAULT (1);
GO
IF COL_LENGTH('dbo.alim_profiles', 'weekend_off') IS NULL
    ALTER TABLE dbo.alim_profiles ADD weekend_off BIT NOT NULL CONSTRAINT DF_alim_profiles_weekend_off DEFAULT (0);
GO

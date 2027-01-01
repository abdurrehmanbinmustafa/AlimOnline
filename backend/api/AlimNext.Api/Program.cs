// Ye file API application ko start karti hai aur tamam services configure karti hai.
using AlimNext.Api.Data;
using AlimNext.Api.Models;
using AlimNext.Api;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);

// Controllers ko application ke HTTP endpoints ke taur par register karte hain.
builder.Services.AddControllers();
builder.Services
    .AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = builder.Environment.IsDevelopment() ? "AlimNext.Session" : "__Host-AlimNext.Session";
        options.Cookie.HttpOnly = true;
        options.Cookie.Path = "/";
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
            ? CookieSecurePolicy.SameAsRequest
            : CookieSecurePolicy.Always;
        options.ExpireTimeSpan = TimeSpan.FromDays(14);
        options.SlidingExpiration = true;
        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };
    });
builder.Services.AddAuthorization();

builder.Logging.ClearProviders();
builder.Logging.AddConsole();
builder.Logging.AddDebug();

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>();
if (allowedOrigins is null || allowedOrigins.Length == 0)
{
    var frontendOrigin = builder.Configuration["Frontend:BaseUrl"];
    allowedOrigins = string.IsNullOrWhiteSpace(frontendOrigin)
        ? new[] { "http://localhost:3000" }
        : new[] { frontendOrigin.TrimEnd('/') };
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
        policy.AllowAnyHeader()
              .AllowAnyMethod()
              .WithOrigins(allowedOrigins)
              .AllowCredentials());
});

builder.Services.AddDbContext<AlimNextDbContext>(options =>
{
    var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
    options.UseSqlServer(connectionString);
});
builder.Services.AddHostedService<QuranAttendanceAutoMarkWorker>();

var app = builder.Build();

await EnsureCoreServicesAsync(app);

app.UseCors("Frontend");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

app.Run();

static async Task EnsureCoreServicesAsync(WebApplication app)
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AlimNextDbContext>();
    await db.Database.ExecuteSqlRawAsync("""
        IF COL_LENGTH('dbo.alim_profiles', 'booking_buffer_minutes') IS NULL
            ALTER TABLE dbo.alim_profiles ADD booking_buffer_minutes INT NOT NULL CONSTRAINT DF_alim_profiles_buffer DEFAULT (0);
        IF COL_LENGTH('dbo.alim_profiles', 'coverage_cities') IS NULL
            ALTER TABLE dbo.alim_profiles ADD coverage_cities NVARCHAR(1000) NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'travel_fee_per_km') IS NULL
            ALTER TABLE dbo.alim_profiles ADD travel_fee_per_km DECIMAL(10,2) NOT NULL CONSTRAINT DF_alim_profiles_travel_fee DEFAULT (0);
        IF COL_LENGTH('dbo.alim_profiles', 'fajr_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD fajr_end_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'dhuhr_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD dhuhr_end_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'jummah_time') IS NULL ALTER TABLE dbo.alim_profiles ADD jummah_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'jummah_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD jummah_end_time TIME NULL;
        IF OBJECT_ID(N'dbo.quran_children', N'U') IS NOT NULL AND COL_LENGTH('dbo.quran_children', 'is_active') IS NULL
            ALTER TABLE dbo.quran_children ADD is_active BIT NOT NULL CONSTRAINT DF_quran_children_is_active DEFAULT (1);
        IF COL_LENGTH('dbo.alim_profiles', 'asr_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD asr_end_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'maghrib_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD maghrib_end_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'isha_end_time') IS NULL ALTER TABLE dbo.alim_profiles ADD isha_end_time TIME NULL;
        IF COL_LENGTH('dbo.alim_availability', 'block_reason') IS NULL
            ALTER TABLE dbo.alim_availability ADD block_reason NVARCHAR(500) NULL;
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.appointment_reschedule_requests', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.appointment_reschedule_requests (
                id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_appointment_reschedule_requests PRIMARY KEY,
                appointment_id INT NOT NULL,
                requested_by_user_id INT NOT NULL,
                proposed_scheduled_at DATETIME2 NOT NULL,
                reason NVARCHAR(1000) NOT NULL,
                status NVARCHAR(20) NOT NULL CONSTRAINT DF_appointment_reschedule_status DEFAULT ('pending'),
                created_at_utc DATETIME2 NOT NULL CONSTRAINT DF_appointment_reschedule_created DEFAULT (SYSUTCDATETIME()),
                responded_at_utc DATETIME2 NULL,
                CONSTRAINT FK_appointment_reschedule_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(id) ON DELETE CASCADE,
                CONSTRAINT FK_appointment_reschedule_users FOREIGN KEY (requested_by_user_id) REFERENCES dbo.users(id)
            );
            CREATE INDEX IX_appointment_reschedule_appointment_status ON dbo.appointment_reschedule_requests(appointment_id, status);
        END
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF COL_LENGTH('dbo.users', 'show_phone_to_customers') IS NULL
            ALTER TABLE dbo.users ADD show_phone_to_customers BIT NOT NULL CONSTRAINT DF_users_show_phone DEFAULT (1);
        IF COL_LENGTH('dbo.users', 'show_email_to_customers') IS NULL
            ALTER TABLE dbo.users ADD show_email_to_customers BIT NOT NULL CONSTRAINT DF_users_show_email DEFAULT (1);
        IF COL_LENGTH('dbo.users', 'show_exact_location_to_customers') IS NULL
            ALTER TABLE dbo.users ADD show_exact_location_to_customers BIT NOT NULL CONSTRAINT DF_users_show_exact_location DEFAULT (0);
        IF COL_LENGTH('dbo.users', 'notify_service_updates') IS NULL ALTER TABLE dbo.users ADD notify_service_updates BIT NOT NULL CONSTRAINT DF_users_notify_service DEFAULT (1);
        IF COL_LENGTH('dbo.users', 'notify_delegations') IS NULL ALTER TABLE dbo.users ADD notify_delegations BIT NOT NULL CONSTRAINT DF_users_notify_delegations DEFAULT (1);
        IF COL_LENGTH('dbo.users', 'notify_quran_updates') IS NULL ALTER TABLE dbo.users ADD notify_quran_updates BIT NOT NULL CONSTRAINT DF_users_notify_quran DEFAULT (1);
        IF COL_LENGTH('dbo.users', 'notify_reviews') IS NULL ALTER TABLE dbo.users ADD notify_reviews BIT NOT NULL CONSTRAINT DF_users_notify_reviews DEFAULT (1);
        IF COL_LENGTH('dbo.users', 'notify_reminders') IS NULL ALTER TABLE dbo.users ADD notify_reminders BIT NOT NULL CONSTRAINT DF_users_notify_reminders DEFAULT (1);
        IF COL_LENGTH('dbo.users', 'reminder_24_hours_before') IS NULL ALTER TABLE dbo.users ADD reminder_24_hours_before BIT NOT NULL CONSTRAINT DF_users_reminder_24h DEFAULT (1);
        IF COL_LENGTH('dbo.users', 'reminder_1_hour_before') IS NULL ALTER TABLE dbo.users ADD reminder_1_hour_before BIT NOT NULL CONSTRAINT DF_users_reminder_1h DEFAULT (1);
        IF OBJECT_ID(N'dbo.quran_enrollments', N'U') IS NOT NULL AND COL_LENGTH('dbo.quran_enrollments', 'student_name') IS NULL ALTER TABLE dbo.quran_enrollments ADD student_name NVARCHAR(200) NULL;
        IF COL_LENGTH('dbo.users', 'gender') IS NULL ALTER TABLE dbo.users ADD gender NVARCHAR(20) NULL;
        IF COL_LENGTH('dbo.users', 'referral_code') IS NULL ALTER TABLE dbo.users ADD referral_code NVARCHAR(32) NULL;
        IF COL_LENGTH('dbo.users', 'referred_by_user_id') IS NULL ALTER TABLE dbo.users ADD referred_by_user_id INT NULL;
        IF COL_LENGTH('dbo.quran_enrollments', 'guardian_name') IS NULL ALTER TABLE dbo.quran_enrollments ADD guardian_name NVARCHAR(200) NULL;
        IF COL_LENGTH('dbo.quran_enrollments', 'guardian_phone') IS NULL ALTER TABLE dbo.quran_enrollments ADD guardian_phone NVARCHAR(30) NULL;
        IF COL_LENGTH('dbo.quran_enrollments', 'guardian_email') IS NULL ALTER TABLE dbo.quran_enrollments ADD guardian_email NVARCHAR(255) NULL;
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_users_referral_code' AND object_id = OBJECT_ID('dbo.users'))
            CREATE UNIQUE INDEX UX_users_referral_code ON dbo.users(referral_code) WHERE referral_code IS NOT NULL;
        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_users_referred_by_user_id' AND object_id = OBJECT_ID('dbo.users'))
            CREATE INDEX IX_users_referred_by_user_id ON dbo.users(referred_by_user_id);
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.password_reset_tokens', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.password_reset_tokens (
                id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_password_reset_tokens PRIMARY KEY,
                user_id INT NOT NULL,
                token_hash CHAR(64) NOT NULL,
                expires_at_utc DATETIME2 NOT NULL,
                used_at_utc DATETIME2 NULL,
                created_at_utc DATETIME2 NOT NULL CONSTRAINT DF_password_reset_tokens_created DEFAULT (SYSUTCDATETIME()),
                CONSTRAINT FK_password_reset_tokens_users FOREIGN KEY (user_id) REFERENCES dbo.users(id) ON DELETE CASCADE
            );
            CREATE UNIQUE INDEX UX_password_reset_tokens_hash ON dbo.password_reset_tokens(token_hash);
            CREATE INDEX IX_password_reset_tokens_user_expiry ON dbo.password_reset_tokens(user_id, expires_at_utc);
        END
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.service_waitlist', N'U') IS NULL
        BEGIN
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
                CONSTRAINT FK_service_waitlist_service FOREIGN KEY (service_id) REFERENCES dbo.services(id)
                ,CONSTRAINT FK_service_waitlist_matched_alim FOREIGN KEY (matched_alim_id) REFERENCES dbo.users(id)
            );
            CREATE INDEX IX_service_waitlist_customer_service_status ON dbo.service_waitlist(customer_id, service_id, status);
        END
        IF COL_LENGTH('dbo.service_waitlist', 'matched_alim_id') IS NULL
            ALTER TABLE dbo.service_waitlist ADD matched_alim_id INT NULL;
        IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_service_waitlist_matched_alim')
            ALTER TABLE dbo.service_waitlist ADD CONSTRAINT FK_service_waitlist_matched_alim FOREIGN KEY (matched_alim_id) REFERENCES dbo.users(id);
        IF OBJECT_ID(N'dbo.conversation_messages', N'U') IS NULL
        BEGIN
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
            CREATE INDEX IX_conversation_messages_request_created ON dbo.conversation_messages(service_request_id, created_at_utc);
        END
        IF OBJECT_ID(N'dbo.support_tickets', N'U') IS NULL
        BEGIN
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
            CREATE INDEX IX_support_tickets_user_created ON dbo.support_tickets(created_by_user_id, created_at_utc);
        END
        IF OBJECT_ID(N'dbo.support_ticket_messages', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.support_ticket_messages (
                id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_support_ticket_messages PRIMARY KEY,
                ticket_id INT NOT NULL,
                sender_id INT NOT NULL,
                body NVARCHAR(4000) NOT NULL,
                created_at_utc DATETIME2 NOT NULL CONSTRAINT DF_support_ticket_messages_created DEFAULT (SYSUTCDATETIME()),
                CONSTRAINT FK_support_ticket_messages_ticket FOREIGN KEY (ticket_id) REFERENCES dbo.support_tickets(id) ON DELETE CASCADE,
                CONSTRAINT FK_support_ticket_messages_sender FOREIGN KEY (sender_id) REFERENCES dbo.users(id)
            );
        END
        IF OBJECT_ID(N'dbo.user_blocks', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.user_blocks (
                blocker_user_id INT NOT NULL,
                blocked_user_id INT NOT NULL,
                created_at_utc DATETIME2 NOT NULL CONSTRAINT DF_user_blocks_created DEFAULT (SYSUTCDATETIME()),
                CONSTRAINT PK_user_blocks PRIMARY KEY (blocker_user_id, blocked_user_id),
                CONSTRAINT FK_user_blocks_blocker FOREIGN KEY (blocker_user_id) REFERENCES dbo.users(id),
                CONSTRAINT FK_user_blocks_blocked FOREIGN KEY (blocked_user_id) REFERENCES dbo.users(id),
                CONSTRAINT CK_user_blocks_not_self CHECK (blocker_user_id <> blocked_user_id)
            );
        END
        IF OBJECT_ID(N'dbo.alim_verification_documents', N'U') IS NULL
        BEGIN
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
            CREATE INDEX IX_alim_verification_documents_alim_uploaded ON dbo.alim_verification_documents(alim_id, uploaded_at_utc);
        END
        """);
    await db.Database.ExecuteSqlRawAsync("""
        DECLARE @schemaName sysname;
        DECLARE @tableName sysname;
        DECLARE @constraintName sysname;
        DECLARE @dropConstraintSql nvarchar(max);
        DECLARE fiqh_constraints CURSOR LOCAL FAST_FORWARD FOR
            SELECT schema_info.name, table_info.name, check_info.name
            FROM sys.check_constraints AS check_info
            INNER JOIN sys.tables AS table_info ON table_info.object_id = check_info.parent_object_id
            INNER JOIN sys.schemas AS schema_info ON schema_info.schema_id = table_info.schema_id
            WHERE table_info.name IN (N'users', N'service_requests')
              AND LOWER(check_info.definition) LIKE N'%fiqh%';

        OPEN fiqh_constraints;
        FETCH NEXT FROM fiqh_constraints INTO @schemaName, @tableName, @constraintName;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @dropConstraintSql = N'ALTER TABLE ' + QUOTENAME(@schemaName) + N'.' + QUOTENAME(@tableName)
                + N' DROP CONSTRAINT ' + QUOTENAME(@constraintName) + N';';
            EXEC sys.sp_executesql @dropConstraintSql;
            FETCH NEXT FROM fiqh_constraints INTO @schemaName, @tableName, @constraintName;
        END;
        CLOSE fiqh_constraints;
        DEALLOCATE fiqh_constraints;
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF EXISTS (
            SELECT 1 FROM sys.columns
            WHERE object_id = OBJECT_ID(N'dbo.users') AND name = N'fiqh' AND max_length < 100)
            ALTER TABLE dbo.users ALTER COLUMN fiqh NVARCHAR(50) NULL;
        IF EXISTS (
            SELECT 1 FROM sys.columns
            WHERE object_id = OBJECT_ID(N'dbo.service_requests') AND name = N'fiqh' AND max_length < 100)
            ALTER TABLE dbo.service_requests ALTER COLUMN fiqh NVARCHAR(50) NULL;
        """);
    var remainingFiqhConstraints = await db.Database.SqlQueryRaw<int>("""
        SELECT COUNT(*) AS [Value]
        FROM sys.check_constraints AS check_info
        INNER JOIN sys.tables AS table_info ON table_info.object_id = check_info.parent_object_id
        WHERE table_info.name IN (N'users', N'service_requests')
          AND LOWER(check_info.definition) LIKE N'%fiqh%'
        """).SingleAsync();
    if (remainingFiqhConstraints > 0)
    {
        throw new InvalidOperationException($"Could not enable additional fiqh values; {remainingFiqhConstraints} database constraint(s) still restrict fiqh.");
    }
    await db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.quran_class_delegations', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.quran_class_delegations (
                id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_quran_class_delegations PRIMARY KEY,
                enrollment_id INT NOT NULL,
                original_alim_id INT NOT NULL,
                substitute_alim_id INT NOT NULL,
                starts_on DATE NOT NULL,
                ends_on DATE NULL,
                is_permanent BIT NOT NULL CONSTRAINT DF_quran_class_delegations_permanent DEFAULT (0),
                reason NVARCHAR(1000) NOT NULL,
                status NVARCHAR(30) NOT NULL CONSTRAINT DF_quran_class_delegations_status DEFAULT ('pending_substitute'),
                created_at DATETIME2 NOT NULL CONSTRAINT DF_quran_class_delegations_created DEFAULT (SYSUTCDATETIME()),
                updated_at DATETIME2 NOT NULL CONSTRAINT DF_quran_class_delegations_updated DEFAULT (SYSUTCDATETIME()),
                CONSTRAINT FK_quran_class_delegations_enrollment FOREIGN KEY (enrollment_id) REFERENCES dbo.quran_enrollments(id) ON DELETE CASCADE,
                CONSTRAINT FK_quran_class_delegations_original FOREIGN KEY (original_alim_id) REFERENCES dbo.users(id),
                CONSTRAINT FK_quran_class_delegations_substitute FOREIGN KEY (substitute_alim_id) REFERENCES dbo.users(id)
            );
            CREATE INDEX IX_quran_class_delegations_enrollment_status ON dbo.quran_class_delegations(enrollment_id, status);
        END
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.service_delegations', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.service_delegations
            (
                id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_service_delegations PRIMARY KEY,
                appointment_id INT NOT NULL,
                service_request_id INT NOT NULL,
                original_alim_id INT NOT NULL,
                substitute_alim_id INT NOT NULL,
                customer_id INT NOT NULL,
                reason NVARCHAR(1000) NOT NULL,
                status NVARCHAR(30) NOT NULL CONSTRAINT DF_service_delegations_status DEFAULT ('pending_substitute'),
                created_at DATETIME2 NOT NULL CONSTRAINT DF_service_delegations_created_at DEFAULT (SYSUTCDATETIME()),
                updated_at DATETIME2 NOT NULL CONSTRAINT DF_service_delegations_updated_at DEFAULT (SYSUTCDATETIME()),
                substitute_responded_at DATETIME2 NULL,
                customer_responded_at DATETIME2 NULL,
                CONSTRAINT FK_service_delegations_appointment FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(id) ON DELETE CASCADE,
                CONSTRAINT FK_service_delegations_request FOREIGN KEY (service_request_id) REFERENCES dbo.service_requests(id),
                CONSTRAINT FK_service_delegations_original_alim FOREIGN KEY (original_alim_id) REFERENCES dbo.users(id),
                CONSTRAINT FK_service_delegations_substitute_alim FOREIGN KEY (substitute_alim_id) REFERENCES dbo.users(id),
                CONSTRAINT FK_service_delegations_customer FOREIGN KEY (customer_id) REFERENCES dbo.users(id)
            );
            CREATE INDEX IX_service_delegations_appointment_id ON dbo.service_delegations(appointment_id);
        END
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF COL_LENGTH('dbo.service_delegations', 'substitute_note') IS NULL
            ALTER TABLE dbo.service_delegations ADD substitute_note NVARCHAR(1000) NULL;
        IF COL_LENGTH('dbo.service_delegations', 'proposed_scheduled_at') IS NULL
            ALTER TABLE dbo.service_delegations ADD proposed_scheduled_at DATETIME2 NULL;
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF COL_LENGTH('dbo.alim_profiles', 'fajr_time') IS NULL ALTER TABLE dbo.alim_profiles ADD fajr_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'dhuhr_time') IS NULL ALTER TABLE dbo.alim_profiles ADD dhuhr_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'asr_time') IS NULL ALTER TABLE dbo.alim_profiles ADD asr_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'maghrib_time') IS NULL ALTER TABLE dbo.alim_profiles ADD maghrib_time TIME NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'isha_time') IS NULL ALTER TABLE dbo.alim_profiles ADD isha_time TIME NULL;
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF EXISTS (
            SELECT 1 FROM sys.check_constraints
            WHERE name = 'CK_alim_availability_time'
              AND OBJECT_DEFINITION(object_id) NOT LIKE '%23:00:00%'
        )
        BEGIN
            ALTER TABLE dbo.alim_availability DROP CONSTRAINT CK_alim_availability_time;
            ALTER TABLE dbo.alim_availability ADD CONSTRAINT CK_alim_availability_time
                CHECK (start_time IS NULL OR end_time IS NULL OR start_time < end_time
                    OR (start_time >= '23:00:00' AND end_time = '00:00:00'));
        END
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF COL_LENGTH('dbo.service_requests', 'request_group_id') IS NULL
            ALTER TABLE dbo.service_requests ADD request_group_id UNIQUEIDENTIFIER NULL;
        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_service_requests_request_group_id' AND object_id = OBJECT_ID('dbo.service_requests'))
            CREATE INDEX IX_service_requests_request_group_id ON dbo.service_requests(request_group_id);
        IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_service_requests_status' AND OBJECT_DEFINITION(object_id) NOT LIKE '%unavailable%')
        BEGIN
            ALTER TABLE dbo.service_requests DROP CONSTRAINT CK_service_requests_status;
            ALTER TABLE dbo.service_requests ADD CONSTRAINT CK_service_requests_status
                CHECK (status IN ('pending', 'accepted', 'confirmed', 'completed', 'cancelled', 'rejected', 'failed', 'unavailable'));
        END
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.quran_lesson_sessions', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.quran_lesson_sessions
            (
                id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_quran_lesson_sessions PRIMARY KEY,
                enrollment_id INT NOT NULL,
                lesson_date DATE NOT NULL,
                surah_number TINYINT NOT NULL,
                start_ayah SMALLINT NOT NULL,
                end_ayah SMALLINT NOT NULL,
                progress_type NVARCHAR(20) NOT NULL,
                status NVARCHAR(20) NOT NULL,
                lesson_note NVARCHAR(500) NULL,
                created_at DATETIME2 NOT NULL CONSTRAINT DF_quran_lesson_sessions_created_at DEFAULT (SYSUTCDATETIME()),
                CONSTRAINT FK_quran_lesson_sessions_enrollment FOREIGN KEY (enrollment_id) REFERENCES dbo.quran_enrollments(id) ON DELETE CASCADE
            );
        END
        -- Mark Ruku anytime: drop the old one-lesson-per-day unique
        -- constraint from existing databases so multiple ruku marks
        -- (Complete/Repeat) can be saved on the same day.
        IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UX_quran_lesson_sessions_enrollment_date' AND parent_object_id = OBJECT_ID('dbo.quran_lesson_sessions'))
            ALTER TABLE dbo.quran_lesson_sessions DROP CONSTRAINT UX_quran_lesson_sessions_enrollment_date;
        IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_quran_lesson_sessions_enrollment_date' AND object_id = OBJECT_ID('dbo.quran_lesson_sessions') AND is_unique_constraint = 0)
            DROP INDEX UX_quran_lesson_sessions_enrollment_date ON dbo.quran_lesson_sessions;
        -- Mark Ruku: quran_ayah_progress must not FK to the optional
        -- verified-dataset table quran_ayahs (created empty until an
        -- import runs). That FK made every ayah-progress insert fail,
        -- surfacing as a 409 the app mislabeled "out of sequence".
        DECLARE @fkName SYSNAME;
        SELECT TOP 1 @fkName = fk.name
        FROM sys.foreign_keys fk
        WHERE fk.parent_object_id = OBJECT_ID('dbo.quran_ayah_progress')
          AND fk.referenced_object_id = OBJECT_ID('dbo.quran_ayahs');
        IF @fkName IS NOT NULL
            EXEC('ALTER TABLE dbo.quran_ayah_progress DROP CONSTRAINT ' + QUOTENAME(@fkName));
        """);
    await db.Database.ExecuteSqlRawAsync("""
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
        END
        """);
    await db.Database.ExecuteSqlRawAsync("""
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
        INSERT INTO dbo.quran_enrollment_schedule_days (enrollment_id, day_of_week, schedule_time)
        SELECT e.id, e.schedule_day, e.schedule_time
        FROM dbo.quran_enrollments e
        WHERE e.schedule_day BETWEEN 0 AND 6
          AND NOT EXISTS (SELECT 1 FROM dbo.quran_enrollment_schedule_days d WHERE d.enrollment_id = e.id AND d.day_of_week = e.schedule_day);
        """);

    // Multi-child Quran tutoring: quran_children table, enrollment
    // child link + gender, per-child uniqueness (ek parent ke kai
    // bache ek hi teacher ke paas parh sakte hain), aur purani
    // enrollments se bache backfill. Sab idempotent hai.
    await db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.quran_children', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.quran_children
            (
                id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_quran_children PRIMARY KEY,
                parent_id INT NOT NULL,
                name NVARCHAR(200) NOT NULL,
                age INT NOT NULL,
                gender NVARCHAR(20) NOT NULL,
                created_at DATETIME2 NOT NULL CONSTRAINT DF_quran_children_created_at DEFAULT (SYSUTCDATETIME()),
                updated_at DATETIME2 NULL,
                CONSTRAINT FK_quran_children_parent FOREIGN KEY (parent_id) REFERENCES dbo.users(id)
            );
            CREATE INDEX IX_quran_children_parent_id ON dbo.quran_children(parent_id);
        END
        IF COL_LENGTH('dbo.quran_enrollments', 'child_id') IS NULL
            ALTER TABLE dbo.quran_enrollments ADD child_id INT NULL;
        IF COL_LENGTH('dbo.quran_enrollments', 'student_gender') IS NULL
            ALTER TABLE dbo.quran_enrollments ADD student_gender NVARCHAR(20) NULL;
        IF COL_LENGTH('dbo.quran_enrollments', 'course_types') IS NULL
            ALTER TABLE dbo.quran_enrollments ADD course_types NVARCHAR(100) NULL;
        IF COL_LENGTH('dbo.quran_enrollments', 'custom_course') IS NULL
            ALTER TABLE dbo.quran_enrollments ADD custom_course NVARCHAR(100) NULL;
        IF COL_LENGTH('dbo.quran_lesson_sessions', 'lesson_note') IS NULL
            ALTER TABLE dbo.quran_lesson_sessions ADD lesson_note NVARCHAR(500) NULL;
        IF COL_LENGTH('dbo.alim_profiles', 'is_available') IS NULL
            ALTER TABLE dbo.alim_profiles ADD is_available BIT NOT NULL CONSTRAINT DF_alim_profiles_is_available DEFAULT (1);
        IF COL_LENGTH('dbo.alim_profiles', 'weekend_off') IS NULL
            ALTER TABLE dbo.alim_profiles ADD weekend_off BIT NOT NULL CONSTRAINT DF_alim_profiles_weekend_off DEFAULT (0);
        """);
    await db.Database.ExecuteSqlRawAsync("""
        IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_quran_enrollments_child' AND parent_object_id = OBJECT_ID('dbo.quran_enrollments'))
            ALTER TABLE dbo.quran_enrollments ADD CONSTRAINT FK_quran_enrollments_child
                FOREIGN KEY (child_id) REFERENCES dbo.quran_children(id);
        -- Purani parent+teacher unique pabandi hatao (kai bache, ek teacher).
        DECLARE @oldUniqueSql NVARCHAR(MAX) = N'';
        SELECT @oldUniqueSql = @oldUniqueSql +
            CASE WHEN kc.object_id IS NOT NULL
                THEN N'ALTER TABLE dbo.quran_enrollments DROP CONSTRAINT ' + QUOTENAME(kc.name) + N';'
                ELSE N'DROP INDEX ' + QUOTENAME(i.name) + N' ON dbo.quran_enrollments;' END
        FROM sys.indexes i
        LEFT JOIN sys.key_constraints kc ON kc.parent_object_id = i.object_id AND kc.unique_index_id = i.index_id
        WHERE i.object_id = OBJECT_ID('dbo.quran_enrollments')
          AND i.is_unique = 1 AND i.is_primary_key = 0 AND i.has_filter = 0
          AND (SELECT COUNT(*) FROM sys.index_columns ic WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id) = 2
          AND EXISTS (SELECT 1 FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                      WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND c.name = 'student_id')
          AND EXISTS (SELECT 1 FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                      WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND c.name = 'teacher_id');
        IF LEN(@oldUniqueSql) > 0 EXEC sp_executesql @oldUniqueSql;
        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_quran_enrollments_student_teacher_child' AND object_id = OBJECT_ID('dbo.quran_enrollments'))
            CREATE UNIQUE INDEX UX_quran_enrollments_student_teacher_child
                ON dbo.quran_enrollments(student_id, teacher_id, child_id) WHERE child_id IS NOT NULL;
        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_quran_enrollments_student_teacher_nochild' AND object_id = OBJECT_ID('dbo.quran_enrollments'))
            CREATE UNIQUE INDEX UX_quran_enrollments_student_teacher_nochild
                ON dbo.quran_enrollments(student_id, teacher_id) WHERE child_id IS NULL;
        -- Purani enrollments jin mein bache ka naam hai, un se child
        -- record bana kar link kar do taake parent ko bacha nazar aye.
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
        UPDATE e SET e.child_id = c.id,
                     e.student_gender = COALESCE(e.student_gender, c.gender)
        FROM dbo.quran_enrollments e
        JOIN dbo.quran_children c
          ON c.parent_id = e.student_id AND c.name = LTRIM(RTRIM(e.student_name))
        WHERE e.child_id IS NULL AND e.student_name IS NOT NULL;
        """);

    var coreServices = new[]
    {
        new Service { Name = "Nikah", Description = "Marriage ceremony", IsActive = true, CreatedAt = DateTime.UtcNow },
        new Service { Name = "Janazah", Description = "Funeral prayer", IsActive = true, CreatedAt = DateTime.UtcNow },
        new Service { Name = "Dua", Description = "Prayer service", IsActive = true, CreatedAt = DateTime.UtcNow },
        new Service { Name = "Quran Khawani", Description = "Quran recitation", IsActive = true, CreatedAt = DateTime.UtcNow },
        new Service { Name = "Aqiqa", Description = "Aqiqah ceremony and related Islamic guidance", IsActive = true, CreatedAt = DateTime.UtcNow },
        new Service { Name = "Quran Tutor", Description = "In-person Quran and Qaida tutoring", IsActive = true, CreatedAt = DateTime.UtcNow },
    };

    foreach (var service in coreServices)
    {
        var exists = await db.Services.AnyAsync(x => x.Name == service.Name);
        if (!exists)
        {
            db.Services.Add(service);
        }
    }

    if (db.ChangeTracker.HasChanges())
    {
        await db.SaveChangesAsync();
    }
}

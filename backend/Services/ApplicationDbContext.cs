using AlimOnlineBackend.Models;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Services;

public class ApplicationDbContext : DbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Alim> Alims => Set<Alim>();
    public DbSet<AlimService> AlimServices => Set<AlimService>();
    public DbSet<Service> Services => Set<Service>();
    public DbSet<Availability> Availabilities => Set<Availability>();
    public DbSet<ServiceRequest> ServiceRequests => Set<ServiceRequest>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<FavoriteAlim> FavoriteAlims => Set<FavoriteAlim>();
    public DbSet<AlimRating> AlimRatings => Set<AlimRating>();
    public DbSet<QuranReadingProgress> QuranReadingProgress => Set<QuranReadingProgress>();
    public DbSet<QuranRukuProgress> QuranRukuProgress => Set<QuranRukuProgress>();
    public DbSet<QuranRukuRepeat> QuranRukuRepeats => Set<QuranRukuRepeat>();
    public DbSet<AppointmentTransfer> AppointmentTransfers => Set<AppointmentTransfer>();

    public void EnsureSupportedServices()
    {
        Database.ExecuteSqlRaw(@"
            SET IDENTITY_INSERT dbo.Services ON;
            BEGIN TRY
                IF NOT EXISTS (SELECT 1 FROM dbo.Services WHERE ServiceId = 1) INSERT dbo.Services (ServiceId, ServiceName) VALUES (1, 'Quranic Consultation');
                IF NOT EXISTS (SELECT 1 FROM dbo.Services WHERE ServiceId = 2) INSERT dbo.Services (ServiceId, ServiceName) VALUES (2, 'Islamic Counseling');
                IF NOT EXISTS (SELECT 1 FROM dbo.Services WHERE ServiceId = 3) INSERT dbo.Services (ServiceId, ServiceName) VALUES (3, 'Fiqh Teaching');
                IF NOT EXISTS (SELECT 1 FROM dbo.Services WHERE ServiceId = 4) INSERT dbo.Services (ServiceId, ServiceName) VALUES (4, 'Nikah');
                IF NOT EXISTS (SELECT 1 FROM dbo.Services WHERE ServiceId = 5) INSERT dbo.Services (ServiceId, ServiceName) VALUES (5, 'Dua');
                IF NOT EXISTS (SELECT 1 FROM dbo.Services WHERE ServiceId = 6) INSERT dbo.Services (ServiceId, ServiceName) VALUES (6, 'Janaza');
                IF NOT EXISTS (SELECT 1 FROM dbo.Services WHERE ServiceId = 7) INSERT dbo.Services (ServiceId, ServiceName) VALUES (7, 'Quran Khawani');
                IF NOT EXISTS (SELECT 1 FROM dbo.Services WHERE ServiceId = 1001) INSERT dbo.Services (ServiceId, ServiceName) VALUES (1001, 'Quran Teaching');
                SET IDENTITY_INSERT dbo.Services OFF;
            END TRY
            BEGIN CATCH
                SET IDENTITY_INSERT dbo.Services OFF;
                THROW;
            END CATCH");
    }

    public void EnsureAlimServices()
    {
        Database.ExecuteSqlRaw(@"
            IF OBJECT_ID(N'dbo.AlimServices', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.AlimServices (
                    AlimId int NOT NULL,
                    ServiceId int NOT NULL,
                    CONSTRAINT PK_AlimServices PRIMARY KEY (AlimId, ServiceId),
                    CONSTRAINT FK_AlimServices_Alims FOREIGN KEY (AlimId)
                        REFERENCES dbo.Alims(AlimId) ON DELETE CASCADE,
                    CONSTRAINT FK_AlimServices_Services FOREIGN KEY (ServiceId)
                        REFERENCES dbo.Services(ServiceId) ON DELETE NO ACTION
                );
            END");
    }

    public void EnsureServiceRequestDetails()
    {
        Database.ExecuteSqlRaw(@"
            IF COL_LENGTH('dbo.ServiceRequests', 'StudentAge') IS NULL
                ALTER TABLE dbo.ServiceRequests ADD StudentAge int NULL;
            IF COL_LENGTH('dbo.ServiceRequests', 'StudentPhone') IS NULL
                ALTER TABLE dbo.ServiceRequests ADD StudentPhone nvarchar(20) NULL;
            IF COL_LENGTH('dbo.ServiceRequests', 'PreferredDays') IS NULL
                ALTER TABLE dbo.ServiceRequests ADD PreferredDays nvarchar(200) NULL;
            IF COL_LENGTH('dbo.ServiceRequests', 'Notes') IS NULL
                ALTER TABLE dbo.ServiceRequests ADD Notes nvarchar(1000) NULL;
            IF COL_LENGTH('dbo.ServiceRequests', 'SearchArea') IS NULL
                ALTER TABLE dbo.ServiceRequests ADD SearchArea nvarchar(20) NULL;
            IF COL_LENGTH('dbo.ServiceRequests', 'IncludeOtherTimes') IS NULL
                ALTER TABLE dbo.ServiceRequests ADD IncludeOtherTimes bit NOT NULL
                    CONSTRAINT DF_ServiceRequests_IncludeOtherTimes DEFAULT (0) WITH VALUES;");
    }

    public void EnsureAppointmentFeedbackDetails()
    {
        Database.ExecuteSqlRaw(@"
            IF COL_LENGTH('dbo.Appointments', 'AlimFeedbackRating') IS NULL
                ALTER TABLE dbo.Appointments ADD AlimFeedbackRating int NULL;
            IF COL_LENGTH('dbo.Appointments', 'AlimFeedback') IS NULL
                ALTER TABLE dbo.Appointments ADD AlimFeedback nvarchar(500) NULL;
            IF COL_LENGTH('dbo.Appointments', 'AlimFeedbackAt') IS NULL
                ALTER TABLE dbo.Appointments ADD AlimFeedbackAt datetime2 NULL;");
    }

    public void EnsureAlimPrayerTimes()
    {
        // EnsureCreated never adds columns to an existing database, so the
        // namaz unavailability windows are added idempotently here.
        Database.ExecuteSqlRaw(@"
            IF COL_LENGTH('dbo.Alims', 'FajrStart') IS NULL
                ALTER TABLE dbo.Alims ADD FajrStart time NULL;
            IF COL_LENGTH('dbo.Alims', 'FajrEnd') IS NULL
                ALTER TABLE dbo.Alims ADD FajrEnd time NULL;
            IF COL_LENGTH('dbo.Alims', 'ZuhrStart') IS NULL
                ALTER TABLE dbo.Alims ADD ZuhrStart time NULL;
            IF COL_LENGTH('dbo.Alims', 'ZuhrEnd') IS NULL
                ALTER TABLE dbo.Alims ADD ZuhrEnd time NULL;
            IF COL_LENGTH('dbo.Alims', 'AsrStart') IS NULL
                ALTER TABLE dbo.Alims ADD AsrStart time NULL;
            IF COL_LENGTH('dbo.Alims', 'AsrEnd') IS NULL
                ALTER TABLE dbo.Alims ADD AsrEnd time NULL;
            IF COL_LENGTH('dbo.Alims', 'MaghribStart') IS NULL
                ALTER TABLE dbo.Alims ADD MaghribStart time NULL;
            IF COL_LENGTH('dbo.Alims', 'MaghribEnd') IS NULL
                ALTER TABLE dbo.Alims ADD MaghribEnd time NULL;
            IF COL_LENGTH('dbo.Alims', 'IshaStart') IS NULL
                ALTER TABLE dbo.Alims ADD IshaStart time NULL;
            IF COL_LENGTH('dbo.Alims', 'IshaEnd') IS NULL
                ALTER TABLE dbo.Alims ADD IshaEnd time NULL;");
    }

    public void EnsureQuranReadingProgress()
    {
        Database.ExecuteSqlRaw(@"
            IF OBJECT_ID(N'dbo.QuranReadingProgress', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.QuranReadingProgress (
                    QuranReadingProgressId int IDENTITY(1,1) NOT NULL
                        CONSTRAINT PK_QuranReadingProgress PRIMARY KEY,
                    CustomerId int NOT NULL,
                    SurahNumber int NOT NULL,
                    SurahName nvarchar(100) NOT NULL,
                    ProgressDate date NOT NULL,
                    StartAyah int NOT NULL,
                    LastAyah int NOT NULL,
                    TotalAyahs int NOT NULL,
                    UpdatedAt datetimeoffset NOT NULL,
                    CONSTRAINT FK_QuranReadingProgress_Customers
                        FOREIGN KEY (CustomerId) REFERENCES dbo.Customers(CustomerId)
                        ON DELETE CASCADE,
                    CONSTRAINT UQ_QuranReadingProgress_Customer_Date_Surah
                        UNIQUE (CustomerId, ProgressDate, SurahNumber),
                    CONSTRAINT CK_QuranReadingProgress_AyahRange
                        CHECK (StartAyah > 0 AND LastAyah >= StartAyah AND TotalAyahs >= LastAyah),
                    CONSTRAINT CK_QuranReadingProgress_SurahNumber
                        CHECK (SurahNumber BETWEEN 1 AND 114)
                );
            END");
    }

    public void EnsureQuranRukuProgress()
    {
        // EnsureCreated never adds tables to an existing database, so the
        // ruku-wise progress table is created idempotently here (same
        // pattern as EnsureQuranReadingProgress). No EF migration needed:
        // existing databases gain the table on next startup, fresh ones
        // get it from the model in OnModelCreating.
        Database.ExecuteSqlRaw(@"
            IF OBJECT_ID(N'dbo.QuranRukuProgress', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.QuranRukuProgress (
                    Id int IDENTITY(1,1) NOT NULL
                        CONSTRAINT PK_QuranRukuProgress PRIMARY KEY,
                    CustomerId int NOT NULL,
                    CompletedRukus int NOT NULL
                        CONSTRAINT DF_QuranRukuProgress_CompletedRukus DEFAULT (0),
                    StartDate date NULL,
                    LastLessonDate date NULL,
                    UpdatedAt datetimeoffset NOT NULL,
                    CONSTRAINT FK_QuranRukuProgress_Customers
                        FOREIGN KEY (CustomerId) REFERENCES dbo.Customers(CustomerId)
                        ON DELETE CASCADE,
                    CONSTRAINT UQ_QuranRukuProgress_Customer
                        UNIQUE (CustomerId),
                    CONSTRAINT CK_QuranRukuProgress_CompletedRukus
                        CHECK (CompletedRukus BETWEEN 0 AND 556),
                    CONSTRAINT CK_QuranRukuProgress_Dates
                        CHECK (StartDate IS NULL OR LastLessonDate IS NULL
                            OR LastLessonDate >= StartDate)
                );
            END");
    }

    public void EnsureQuranRukuRepeats()
    {
        // EnsureCreated never adds tables to an existing database, so
        // the per-ruku repeat-count table is created idempotently here
        // (same pattern as EnsureQuranRukuProgress): existing databases
        // gain it on next startup, fresh ones get it from the model.
        Database.ExecuteSqlRaw(@"
            IF OBJECT_ID(N'dbo.QuranRukuRepeats', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.QuranRukuRepeats (
                    Id int IDENTITY(1,1) NOT NULL
                        CONSTRAINT PK_QuranRukuRepeats PRIMARY KEY,
                    CustomerId int NOT NULL,
                    RukuNumber int NOT NULL,
                    RepeatCount int NOT NULL
                        CONSTRAINT DF_QuranRukuRepeats_RepeatCount DEFAULT (0),
                    UpdatedAt datetimeoffset NOT NULL,
                    CONSTRAINT FK_QuranRukuRepeats_Customers
                        FOREIGN KEY (CustomerId) REFERENCES dbo.Customers(CustomerId)
                        ON DELETE CASCADE,
                    CONSTRAINT UQ_QuranRukuRepeats_Customer_Ruku
                        UNIQUE (CustomerId, RukuNumber),
                    CONSTRAINT CK_QuranRukuRepeats_RukuNumber
                        CHECK (RukuNumber BETWEEN 1 AND 556),
                    CONSTRAINT CK_QuranRukuRepeats_RepeatCount
                        CHECK (RepeatCount >= 1)
                );
            END");
    }

    public void EnsureAppointmentTransfers()
    {
        // EnsureCreated never adds tables to an existing database, so the
        // transfer-history table is created idempotently here (same
        // pattern as EnsureQuranRukuProgress).
        Database.ExecuteSqlRaw(@"
            IF OBJECT_ID(N'dbo.AppointmentTransfers', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.AppointmentTransfers (
                    Id int IDENTITY(1,1) NOT NULL
                        CONSTRAINT PK_AppointmentTransfers PRIMARY KEY,
                    AppointmentId int NOT NULL,
                    RequestId int NULL,
                    FromAlimId int NOT NULL,
                    ToAlimId int NOT NULL,
                    Reason nvarchar(500) NULL,
                    TransferredAt datetimeoffset NOT NULL,
                    CONSTRAINT FK_AppointmentTransfers_Appointments
                        FOREIGN KEY (AppointmentId) REFERENCES dbo.Appointments(AppointmentId)
                        ON DELETE NO ACTION,
                    CONSTRAINT FK_AppointmentTransfers_FromAlim
                        FOREIGN KEY (FromAlimId) REFERENCES dbo.Alims(AlimId)
                        ON DELETE NO ACTION,
                    CONSTRAINT FK_AppointmentTransfers_ToAlim
                        FOREIGN KEY (ToAlimId) REFERENCES dbo.Alims(AlimId)
                        ON DELETE NO ACTION,
                    CONSTRAINT CK_AppointmentTransfers_DifferentAlims
                        CHECK (FromAlimId <> ToAlimId)
                );
                CREATE INDEX IX_AppointmentTransfers_AppointmentId
                    ON dbo.AppointmentTransfers(AppointmentId);
            END");
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // User constraints
        modelBuilder.Entity<User>()
            .HasKey(u => u.UserId);
        modelBuilder.Entity<User>()
            .HasIndex(u => u.Email)
            .IsUnique();
        modelBuilder.Entity<User>()
            .HasIndex(u => u.PhoneNumber)
            .IsUnique();

        // Customer relationships
        modelBuilder.Entity<Customer>()
            .HasOne(c => c.User)
            .WithOne(u => u.Customer)
            .HasForeignKey<Customer>(c => c.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // Alim relationships
        modelBuilder.Entity<Alim>()
            .HasOne(a => a.User)
            .WithOne(u => u.Alim)
            .HasForeignKey<Alim>(a => a.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<AlimService>(entity =>
        {
            entity.ToTable("AlimServices");
            entity.HasKey(alimService => new { alimService.AlimId, alimService.ServiceId });
            entity.HasOne(alimService => alimService.Alim)
                .WithMany(alim => alim.SupportedServices)
                .HasForeignKey(alimService => alimService.AlimId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(alimService => alimService.Service)
                .WithMany(service => service.SupportedByAlims)
                .HasForeignKey(alimService => alimService.ServiceId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        // Availability relationships
        modelBuilder.Entity<Availability>()
            .HasOne(a => a.Alim)
            .WithMany(al => al.Availabilities)
            .HasForeignKey(a => a.AlimId)
            .OnDelete(DeleteBehavior.Cascade);

        // ServiceRequest relationships
        modelBuilder.Entity<ServiceRequest>()
            .HasOne(sr => sr.Customer)
            .WithMany(c => c.ServiceRequests)
            .HasForeignKey(sr => sr.CustomerId)
            .OnDelete(DeleteBehavior.Cascade);
        
        modelBuilder.Entity<ServiceRequest>()
            .HasOne(sr => sr.Service)
            .WithMany(s => s.ServiceRequests)
            .HasForeignKey(sr => sr.ServiceId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<ServiceRequest>()
            .HasOne(sr => sr.Alim)
            .WithMany(a => a.ServiceRequests)
            .HasForeignKey(sr => sr.AlimId)
            .OnDelete(DeleteBehavior.Restrict);

        // Appointment relationships
        modelBuilder.Entity<Appointment>()
            .HasOne(ap => ap.Alim)
            .WithMany(a => a.Appointments)
            .HasForeignKey(ap => ap.AlimId)
            .OnDelete(DeleteBehavior.Restrict);
        
        modelBuilder.Entity<Appointment>()
            .HasOne(ap => ap.Customer)
            .WithMany(c => c.Appointments)
            .HasForeignKey(ap => ap.CustomerId)
            .OnDelete(DeleteBehavior.Cascade);
        
        modelBuilder.Entity<Appointment>()
            .HasOne(ap => ap.Service)
            .WithMany(s => s.Appointments)
            .HasForeignKey(ap => ap.ServiceId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<FavoriteAlim>()
            .HasIndex(favorite => new { favorite.CustomerId, favorite.AlimId })
            .IsUnique();
        modelBuilder.Entity<FavoriteAlim>()
            .HasOne(favorite => favorite.Customer)
            .WithMany(customer => customer.FavoriteAlims)
            .HasForeignKey(favorite => favorite.CustomerId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<FavoriteAlim>()
            .HasOne(favorite => favorite.Alim)
            .WithMany(alim => alim.FavoriteAlims)
            .HasForeignKey(favorite => favorite.AlimId)
            .OnDelete(DeleteBehavior.NoAction);

        modelBuilder.Entity<AlimRating>()
            .HasIndex(rating => rating.AppointmentId)
            .IsUnique();
        modelBuilder.Entity<AlimRating>()
            .HasOne(rating => rating.Appointment)
            .WithOne(appointment => appointment.Rating)
            .HasForeignKey<AlimRating>(rating => rating.AppointmentId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<AlimRating>()
            .HasOne(rating => rating.Customer)
            .WithMany(customer => customer.Ratings)
            .HasForeignKey(rating => rating.CustomerId)
            .OnDelete(DeleteBehavior.NoAction);
        modelBuilder.Entity<AlimRating>()
            .HasOne(rating => rating.Alim)
            .WithMany(alim => alim.Ratings)
            .HasForeignKey(rating => rating.AlimId)
            .OnDelete(DeleteBehavior.NoAction);

        modelBuilder.Entity<QuranReadingProgress>(entity =>
        {
            entity.ToTable("QuranReadingProgress");
            entity.HasKey(progress => progress.QuranReadingProgressId);
            entity.HasIndex(progress => new
                {
                    progress.CustomerId,
                    progress.ProgressDate,
                    progress.SurahNumber,
                })
                .IsUnique();
            entity.Property(progress => progress.ProgressDate)
                .HasColumnType("date");
            entity.Property(progress => progress.SurahName)
                .HasMaxLength(100)
                .IsRequired();
            entity.HasOne(progress => progress.Customer)
                .WithMany()
                .HasForeignKey(progress => progress.CustomerId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranRukuProgress>(entity =>
        {
            entity.ToTable("QuranRukuProgress");
            entity.HasKey(progress => progress.Id);
            // One ruku progress row per customer.
            entity.HasIndex(progress => progress.CustomerId)
                .IsUnique();
            entity.Property(progress => progress.CompletedRukus)
                .HasDefaultValue(0);
            entity.Property(progress => progress.StartDate)
                .HasColumnType("date");
            entity.Property(progress => progress.LastLessonDate)
                .HasColumnType("date");
            entity.HasOne(progress => progress.Customer)
                .WithMany()
                .HasForeignKey(progress => progress.CustomerId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranRukuRepeat>(entity =>
        {
            entity.ToTable("QuranRukuRepeats");
            entity.HasKey(repeat => repeat.Id);
            // One repeat-count row per (customer, ruku).
            entity.HasIndex(repeat => new { repeat.CustomerId, repeat.RukuNumber })
                .IsUnique();
            entity.Property(repeat => repeat.RepeatCount)
                .HasDefaultValue(0);
            entity.HasOne(repeat => repeat.Customer)
                .WithMany()
                .HasForeignKey(repeat => repeat.CustomerId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AppointmentTransfer>(entity =>
        {
            entity.ToTable("AppointmentTransfers");
            entity.HasKey(transfer => transfer.Id);
            entity.HasIndex(transfer => transfer.AppointmentId);
            entity.Property(transfer => transfer.Reason)
                .HasMaxLength(500);
            // NoAction everywhere: history must survive and multiple
            // cascade paths (appointment + two alims) would be rejected
            // by SQL Server.
            entity.HasOne(transfer => transfer.Appointment)
                .WithMany()
                .HasForeignKey(transfer => transfer.AppointmentId)
                .OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(transfer => transfer.FromAlim)
                .WithMany()
                .HasForeignKey(transfer => transfer.FromAlimId)
                .OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(transfer => transfer.ToAlim)
                .WithMany()
                .HasForeignKey(transfer => transfer.ToAlimId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        // Seed all supported service names used by the app, while preserving legacy rows.
        modelBuilder.Entity<Service>().HasData(
            new Service { ServiceId = 1, ServiceName = "Quranic Consultation" },
            new Service { ServiceId = 2, ServiceName = "Islamic Counseling" },
            new Service { ServiceId = 3, ServiceName = "Fiqh Teaching" },
            new Service { ServiceId = 4, ServiceName = "Nikah" },
            new Service { ServiceId = 5, ServiceName = "Dua" },
            new Service { ServiceId = 6, ServiceName = "Janaza" },
            new Service { ServiceId = 7, ServiceName = "Quran Khawani" },
            new Service { ServiceId = 1001, ServiceName = "Quran Teaching" }
        );
    }
}


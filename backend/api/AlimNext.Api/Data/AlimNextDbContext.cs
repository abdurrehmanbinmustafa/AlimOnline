// Ye EF Core context C# models ko SQL Server tables ke saath connect karta hai.
using AlimNext.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Data;

public class AlimNextDbContext(DbContextOptions<AlimNextDbContext> options) : DbContext(options)
{
    // Har DbSet database ki related table ka query entry point hai.
    public DbSet<User> Users => Set<User>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<ServiceWaitlistEntry> ServiceWaitlistEntries => Set<ServiceWaitlistEntry>();
    public DbSet<ConversationMessage> ConversationMessages => Set<ConversationMessage>();
    public DbSet<SupportTicket> SupportTickets => Set<SupportTicket>();
    public DbSet<SupportTicketMessage> SupportTicketMessages => Set<SupportTicketMessage>();
    public DbSet<UserBlock> UserBlocks => Set<UserBlock>();
    public DbSet<AlimVerificationDocument> AlimVerificationDocuments => Set<AlimVerificationDocument>();
    public DbSet<AlimProfile> AlimProfiles => Set<AlimProfile>();
    public DbSet<Service> Services => Set<Service>();
    public DbSet<AlimService> AlimServices => Set<AlimService>();
    public DbSet<AlimLanguage> AlimLanguages => Set<AlimLanguage>();
    public DbSet<AlimAvailability> AlimAvailability => Set<AlimAvailability>();
    public DbSet<ServiceRequest> ServiceRequests => Set<ServiceRequest>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<AppointmentRescheduleRequest> AppointmentRescheduleRequests => Set<AppointmentRescheduleRequest>();
    public DbSet<ServiceDelegation> ServiceDelegations => Set<ServiceDelegation>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<FavoriteAlim> FavoriteAlims => Set<FavoriteAlim>();
    public DbSet<QuranChild> QuranChildren => Set<QuranChild>();
    public DbSet<QuranEnrollment> QuranEnrollments => Set<QuranEnrollment>();
    public DbSet<QuranClassDelegation> QuranClassDelegations => Set<QuranClassDelegation>();
    public DbSet<QuranEnrollmentScheduleDay> QuranEnrollmentScheduleDays => Set<QuranEnrollmentScheduleDay>();
    public DbSet<QuranScheduleChangeRequest> QuranScheduleChangeRequests => Set<QuranScheduleChangeRequest>();
    public DbSet<QuranLesson> QuranLessons => Set<QuranLesson>();
    public DbSet<QuranAttendance> QuranAttendance => Set<QuranAttendance>();
    public DbSet<QuranAyahProgress> QuranAyahProgress => Set<QuranAyahProgress>();
    public DbSet<QuranLessonSession> QuranLessonSessions => Set<QuranLessonSession>();
    public DbSet<QuranDatasetSource> QuranDatasetSources => Set<QuranDatasetSource>();
    public DbSet<QuranSurah> QuranSurahs => Set<QuranSurah>();
    public DbSet<QuranAyah> QuranAyahs => Set<QuranAyah>();
    public DbSet<QuranRuku> QuranRukus => Set<QuranRuku>();
    public DbSet<QuranJuz> QuranJuzs => Set<QuranJuz>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Yahan table names, keys, relationships aur column rules define hote hain.
        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("users", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.PasswordHash).HasColumnName("password_hash");
            entity.Property(x => x.Role).HasColumnName("role").HasMaxLength(20);
            entity.Property(x => x.FullName).HasColumnName("full_name").HasMaxLength(200);
            entity.Property(x => x.Email).HasColumnName("email").HasMaxLength(255);
            entity.Property(x => x.Phone).HasColumnName("phone").HasMaxLength(30);
            entity.Property(x => x.AvatarUrl).HasColumnName("avatar_url");
            entity.Property(x => x.Age).HasColumnName("age");
            entity.Property(x => x.Gender).HasColumnName("gender").HasMaxLength(20);
            entity.Property(x => x.IsActive).HasColumnName("is_active").HasDefaultValue(true);
            entity.Property(x => x.City).HasColumnName("city").HasMaxLength(100);
            entity.Property(x => x.Fiqh).HasColumnName("fiqh").HasMaxLength(50);
            entity.Property(x => x.ReferredByUserId).HasColumnName("referred_by_user_id");
            entity.Property(x => x.ReferralCode).HasColumnName("referral_code").HasMaxLength(32);
            entity.HasIndex(x => x.ReferralCode).IsUnique().HasDatabaseName("UX_users_referral_code").HasFilter("[referral_code] IS NOT NULL");
            entity.HasIndex(x => x.ReferredByUserId).HasDatabaseName("IX_users_referred_by_user_id");
            entity.Property(x => x.ShowPhoneToCustomers).HasColumnName("show_phone_to_customers");
            entity.Property(x => x.ShowEmailToCustomers).HasColumnName("show_email_to_customers");
            entity.Property(x => x.ShowExactLocationToCustomers).HasColumnName("show_exact_location_to_customers");
            entity.Property(x => x.NotifyServiceUpdates).HasColumnName("notify_service_updates");
            entity.Property(x => x.NotifyDelegations).HasColumnName("notify_delegations");
            entity.Property(x => x.NotifyQuranUpdates).HasColumnName("notify_quran_updates");
            entity.Property(x => x.NotifyReviews).HasColumnName("notify_reviews");
            entity.Property(x => x.NotifyReminders).HasColumnName("notify_reminders");
            entity.Property(x => x.Reminder24HoursBefore).HasColumnName("reminder_24_hours_before");
            entity.Property(x => x.Reminder1HourBefore).HasColumnName("reminder_1_hour_before");
            entity.Property(x => x.IsActive).HasColumnName("is_active");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasIndex(x => x.Email).IsUnique();
        });

        modelBuilder.Entity<PasswordResetToken>(entity =>
        {
            entity.ToTable("password_reset_tokens", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.UserId).HasColumnName("user_id");
            entity.Property(x => x.TokenHash).HasColumnName("token_hash").HasMaxLength(64).IsUnicode(false);
            entity.Property(x => x.ExpiresAtUtc).HasColumnName("expires_at_utc");
            entity.Property(x => x.UsedAtUtc).HasColumnName("used_at_utc");
            entity.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc");
            entity.HasIndex(x => x.TokenHash).IsUnique();
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AlimProfile>(entity =>
        {
            entity.ToTable("alim_profiles", "dbo");
            entity.HasKey(x => x.UserId);
            entity.Property(x => x.UserId).HasColumnName("user_id");
            entity.Property(x => x.Bio).HasColumnName("bio");
            entity.Property(x => x.ExperienceYears).HasColumnName("experience_years");
            entity.Property(x => x.Qualification).HasColumnName("qualification").HasMaxLength(255);
            entity.Property(x => x.RatingAvg).HasColumnName("rating_avg").HasPrecision(3, 2);
            entity.Property(x => x.RatingCount).HasColumnName("rating_count");
            entity.Property(x => x.Area).HasColumnName("area").HasMaxLength(255);
            entity.Property(x => x.CoverageCities).HasColumnName("coverage_cities").HasMaxLength(1000);
            entity.Property(x => x.Latitude).HasColumnName("latitude").HasPrecision(10, 7);
            entity.Property(x => x.Longitude).HasColumnName("longitude").HasPrecision(10, 7);
            entity.Property(x => x.SearchRadiusKm).HasColumnName("search_radius_km").HasPrecision(6, 2);
            entity.Property(x => x.BookingBufferMinutes).HasColumnName("booking_buffer_minutes");
            entity.Property(x => x.TravelFeePerKm).HasColumnName("travel_fee_per_km").HasPrecision(10, 2);
            entity.Property(x => x.FajrTime).HasColumnName("fajr_time");
            entity.Property(x => x.FajrEndTime).HasColumnName("fajr_end_time");
            entity.Property(x => x.DhuhrTime).HasColumnName("dhuhr_time");
            entity.Property(x => x.DhuhrEndTime).HasColumnName("dhuhr_end_time");
            entity.Property(x => x.JummahTime).HasColumnName("jummah_time");
            entity.Property(x => x.JummahEndTime).HasColumnName("jummah_end_time");
            entity.Property(x => x.AsrTime).HasColumnName("asr_time");
            entity.Property(x => x.AsrEndTime).HasColumnName("asr_end_time");
            entity.Property(x => x.MaghribTime).HasColumnName("maghrib_time");
            entity.Property(x => x.MaghribEndTime).HasColumnName("maghrib_end_time");
            entity.Property(x => x.IshaTime).HasColumnName("isha_time");
            entity.Property(x => x.IshaEndTime).HasColumnName("isha_end_time");
            entity.Property(x => x.IsAvailable).HasColumnName("is_available").HasDefaultValue(true);
            entity.Property(x => x.WeekendOff).HasColumnName("weekend_off").HasDefaultValue(false);
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasOne(x => x.User)
                .WithOne(x => x.AlimProfile)
                .HasForeignKey<AlimProfile>(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Service>(entity =>
        {
            entity.ToTable("services", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasColumnName("name").HasMaxLength(200);
            entity.Property(x => x.Description).HasColumnName("description");
            entity.Property(x => x.DurationMinutes).HasColumnName("duration_minutes");
            entity.Property(x => x.Price).HasColumnName("price").HasPrecision(10, 2);
            entity.Property(x => x.IsActive).HasColumnName("is_active");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
        });

        modelBuilder.Entity<AlimService>(entity =>
        {
            entity.ToTable("alim_services", "dbo");
            entity.HasKey(x => new { x.AlimUserId, x.ServiceId });
            entity.Property(x => x.AlimUserId).HasColumnName("alim_user_id");
            entity.Property(x => x.ServiceId).HasColumnName("service_id");
            entity.Property(x => x.PriceOverride).HasColumnName("price_override").HasPrecision(10, 2);
            entity.HasOne(x => x.Alim).WithMany().HasForeignKey(x => x.AlimUserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Service).WithMany().HasForeignKey(x => x.ServiceId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AlimLanguage>(entity =>
        {
            entity.ToTable("alim_languages", "dbo");
            entity.HasKey(x => new { x.AlimUserId, x.Language });
            entity.Property(x => x.AlimUserId).HasColumnName("alim_user_id");
            entity.Property(x => x.Language).HasColumnName("language").HasMaxLength(100);
            entity.HasOne(x => x.Alim).WithMany().HasForeignKey(x => x.AlimUserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AlimAvailability>(entity =>
        {
            entity.ToTable("alim_availability", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AlimUserId).HasColumnName("alim_user_id");
            entity.Property(x => x.IsRecurring).HasColumnName("is_recurring");
            entity.Property(x => x.Weekday).HasColumnName("weekday");
            entity.Property(x => x.StartTime).HasColumnName("start_time");
            entity.Property(x => x.EndTime).HasColumnName("end_time");
            entity.Property(x => x.StartDateTime).HasColumnName("start_datetime");
            entity.Property(x => x.EndDateTime).HasColumnName("end_datetime");
            entity.Property(x => x.IsBooked).HasColumnName("is_booked");
            entity.Property(x => x.BlockReason).HasColumnName("block_reason").HasMaxLength(500);
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.HasOne(x => x.Alim).WithMany().HasForeignKey(x => x.AlimUserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ServiceRequest>(entity =>
        {
            entity.ToTable("service_requests", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.CustomerId).HasColumnName("customer_id");
            entity.Property(x => x.AlimId).HasColumnName("alim_id");
            entity.Property(x => x.ServiceId).HasColumnName("service_id");
            entity.Property(x => x.Fiqh).HasColumnName("fiqh").HasMaxLength(50);
            entity.Property(x => x.Location).HasColumnName("location").HasMaxLength(255);
            entity.Property(x => x.Latitude).HasColumnName("latitude").HasPrecision(10, 7);
            entity.Property(x => x.Longitude).HasColumnName("longitude").HasPrecision(10, 7);
            entity.Property(x => x.RequestDate).HasColumnName("request_date");
            entity.Property(x => x.RequestTime).HasColumnName("request_time");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.Notes).HasColumnName("notes");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Alim).WithMany().HasForeignKey(x => x.AlimId).OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(x => x.Service).WithMany().HasForeignKey(x => x.ServiceId).OnDelete(DeleteBehavior.SetNull);
            entity.Property(x => x.IsRecurring).HasColumnName("is_recurring");
            entity.Property(x => x.RecurrenceType).HasColumnName("recurrence_type").HasMaxLength(20);
            entity.Property(x => x.RecurrenceDay).HasColumnName("recurrence_day");
            entity.Property(x => x.RecurrenceDate).HasColumnName("recurrence_date");
            entity.Property(x => x.StartDate).HasColumnName("start_date");
            entity.Property(x => x.EndDate).HasColumnName("end_date");
            entity.Property(x => x.ParentRequestId).HasColumnName("parent_request_id");
            entity.Property(x => x.RequestGroupId).HasColumnName("request_group_id");
            entity.HasIndex(x => x.RequestGroupId).HasDatabaseName("IX_service_requests_request_group_id");
            entity.HasOne(x => x.ParentRequest).WithMany(x => x.Occurrences).HasForeignKey(x => x.ParentRequestId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<Appointment>(entity =>
        {
            entity.ToTable("appointments", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ServiceRequestId).HasColumnName("service_request_id");
            entity.Property(x => x.ScheduledAt).HasColumnName("scheduled_at");
            entity.Property(x => x.DurationMinutes).HasColumnName("duration_minutes");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.AlimFeedbackSkipped).HasColumnName("alim_feedback_skipped");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasOne(x => x.ServiceRequest).WithMany().HasForeignKey(x => x.ServiceRequestId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AppointmentRescheduleRequest>(entity =>
        {
            entity.ToTable("appointment_reschedule_requests", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AppointmentId).HasColumnName("appointment_id");
            entity.Property(x => x.RequestedByUserId).HasColumnName("requested_by_user_id");
            entity.Property(x => x.ProposedScheduledAt).HasColumnName("proposed_scheduled_at");
            entity.Property(x => x.Reason).HasColumnName("reason").HasMaxLength(1000);
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc");
            entity.Property(x => x.RespondedAtUtc).HasColumnName("responded_at_utc");
            entity.HasIndex(x => new { x.AppointmentId, x.Status });
            entity.HasOne(x => x.Appointment).WithMany().HasForeignKey(x => x.AppointmentId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.RequestedByUser).WithMany().HasForeignKey(x => x.RequestedByUserId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<ServiceDelegation>(entity =>
        {
            entity.ToTable("service_delegations", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.AppointmentId).HasColumnName("appointment_id");
            entity.Property(x => x.ServiceRequestId).HasColumnName("service_request_id");
            entity.Property(x => x.OriginalAlimId).HasColumnName("original_alim_id");
            entity.Property(x => x.SubstituteAlimId).HasColumnName("substitute_alim_id");
            entity.Property(x => x.CustomerId).HasColumnName("customer_id");
            entity.Property(x => x.Reason).HasColumnName("reason").HasMaxLength(1000);
            entity.Property(x => x.SubstituteNote).HasColumnName("substitute_note").HasMaxLength(1000);
            entity.Property(x => x.ProposedScheduledAt).HasColumnName("proposed_scheduled_at");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(30);
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.Property(x => x.SubstituteRespondedAt).HasColumnName("substitute_responded_at");
            entity.Property(x => x.CustomerRespondedAt).HasColumnName("customer_responded_at");
            entity.HasIndex(x => x.AppointmentId).HasDatabaseName("IX_service_delegations_appointment_id");
            entity.HasOne(x => x.Appointment).WithMany().HasForeignKey(x => x.AppointmentId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.ServiceRequest).WithMany().HasForeignKey(x => x.ServiceRequestId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.OriginalAlim).WithMany().HasForeignKey(x => x.OriginalAlimId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.SubstituteAlim).WithMany().HasForeignKey(x => x.SubstituteAlimId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<Review>(entity =>
        {
            entity.ToTable("reviews", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AppointmentId).HasColumnName("appointment_id");
            entity.Property(x => x.ReviewerId).HasColumnName("reviewer_id");
            entity.Property(x => x.RevieweeId).HasColumnName("reviewee_id");
            entity.Property(x => x.Rating).HasColumnName("rating");
            entity.Property(x => x.Comment).HasColumnName("comment");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.HasOne(x => x.Reviewer).WithMany().HasForeignKey(x => x.ReviewerId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Reviewee).WithMany().HasForeignKey(x => x.RevieweeId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<FavoriteAlim>(entity =>
        {
            entity.ToTable("favorite_alims", "dbo");
            entity.HasKey(x => new { x.CustomerId, x.AlimId });
            entity.Property(x => x.CustomerId).HasColumnName("customer_id");
            entity.Property(x => x.AlimId).HasColumnName("alim_id");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Alim).WithMany().HasForeignKey(x => x.AlimId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<QuranChild>(entity =>
        {
            entity.ToTable("quran_children", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ParentId).HasColumnName("parent_id");
            entity.Property(x => x.Name).HasColumnName("name").HasMaxLength(200);
            entity.Property(x => x.Age).HasColumnName("age");
            entity.Property(x => x.Gender).HasColumnName("gender").HasMaxLength(20);
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasOne(x => x.Parent).WithMany().HasForeignKey(x => x.ParentId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => x.ParentId).HasDatabaseName("IX_quran_children_parent_id");
        });

        modelBuilder.Entity<QuranEnrollment>(entity =>
        {
            entity.ToTable("quran_enrollments", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.StudentId).HasColumnName("student_id");
            entity.Property(x => x.ChildId).HasColumnName("child_id");
            entity.Property(x => x.TeacherId).HasColumnName("teacher_id");
            entity.Property(x => x.IsActive).HasColumnName("is_active");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.StudentAge).HasColumnName("student_age");
            entity.Property(x => x.StudentName).HasColumnName("student_name").HasMaxLength(200);
            entity.Property(x => x.StudentGender).HasColumnName("student_gender").HasMaxLength(20);
            entity.Property(x => x.CourseTypes).HasColumnName("course_types").HasMaxLength(100);
            entity.Property(x => x.CustomCourse).HasColumnName("custom_course").HasMaxLength(100);
            entity.Property(x => x.Location).HasColumnName("location").HasMaxLength(255);
            entity.Property(x => x.Latitude).HasColumnName("latitude").HasPrecision(10, 7);
            entity.Property(x => x.Longitude).HasColumnName("longitude").HasPrecision(10, 7);
            entity.Property(x => x.ScheduleDay).HasColumnName("schedule_day");
            entity.Property(x => x.ScheduleTime).HasColumnName("schedule_time");
            entity.Property(x => x.Notes).HasColumnName("notes");
            entity.Property(x => x.GuardianName).HasColumnName("guardian_name").HasMaxLength(200);
            entity.Property(x => x.GuardianPhone).HasColumnName("guardian_phone").HasMaxLength(30);
            entity.Property(x => x.GuardianEmail).HasColumnName("guardian_email").HasMaxLength(255);
            entity.Property(x => x.RequestedAt).HasColumnName("requested_at");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasOne(x => x.Student).WithMany().HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Teacher).WithMany().HasForeignKey(x => x.TeacherId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Child).WithMany().HasForeignKey(x => x.ChildId).OnDelete(DeleteBehavior.NoAction);
            // Ek parent ke kai bache ek hi teacher ke paas ho sakte hain:
            // uniqueness ab per child hai, sirf parent+teacher par nahi.
            entity.HasIndex(x => new { x.StudentId, x.TeacherId, x.ChildId }).IsUnique()
                .HasDatabaseName("UX_quran_enrollments_student_teacher_child")
                .HasFilter("[child_id] IS NOT NULL");
            entity.HasIndex(x => new { x.StudentId, x.TeacherId }).IsUnique()
                .HasDatabaseName("UX_quran_enrollments_student_teacher_nochild")
                .HasFilter("[child_id] IS NULL");
        });

        modelBuilder.Entity<QuranEnrollmentScheduleDay>(entity =>
        {
            entity.ToTable("quran_enrollment_schedule_days", "dbo");
            entity.HasKey(x => new { x.EnrollmentId, x.DayOfWeek });
            entity.Property(x => x.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(x => x.DayOfWeek).HasColumnName("day_of_week");
            entity.Property(x => x.ScheduleTime).HasColumnName("schedule_time");
            entity.HasOne(x => x.Enrollment).WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranClassDelegation>(entity =>
        {
            entity.ToTable("quran_class_delegations", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(x => x.OriginalAlimId).HasColumnName("original_alim_id");
            entity.Property(x => x.SubstituteAlimId).HasColumnName("substitute_alim_id");
            entity.Property(x => x.StartsOn).HasColumnName("starts_on");
            entity.Property(x => x.EndsOn).HasColumnName("ends_on");
            entity.Property(x => x.IsPermanent).HasColumnName("is_permanent");
            entity.Property(x => x.Reason).HasColumnName("reason").HasMaxLength(1000);
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(30);
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasIndex(x => new { x.EnrollmentId, x.Status });
            entity.HasOne(x => x.Enrollment).WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranScheduleChangeRequest>(entity =>
        {
            entity.ToTable("quran_schedule_change_requests", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(x => x.ProposedScheduleJson).HasColumnName("proposed_schedule_json");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.RequestedAt).HasColumnName("requested_at");
            entity.Property(x => x.RespondedAt).HasColumnName("responded_at");
            entity.HasIndex(x => x.EnrollmentId).IsUnique().HasFilter("[status] = N'Pending'");
            entity.HasOne(x => x.Enrollment).WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranLesson>(entity =>
        {
            entity.ToTable("quran_lessons", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(x => x.StudentId).HasColumnName("student_id");
            entity.Property(x => x.TeacherId).HasColumnName("teacher_id");
            entity.Property(x => x.LessonTitle).HasColumnName("lesson_title").HasMaxLength(255);
            entity.Property(x => x.LessonType).HasColumnName("lesson_type").HasMaxLength(20);
            entity.Property(x => x.LessonReference).HasColumnName("lesson_reference").HasMaxLength(255);
            entity.Property(x => x.LessonDate).HasColumnName("lesson_date");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.Notes).HasColumnName("notes");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasOne(x => x.Enrollment).WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranAttendance>(entity =>
        {
            entity.ToTable("quran_attendance", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(x => x.StudentId).HasColumnName("student_id");
            entity.Property(x => x.TeacherId).HasColumnName("teacher_id");
            entity.Property(x => x.LessonId).HasColumnName("lesson_id");
            entity.Property(x => x.AttendanceDate).HasColumnName("attendance_date");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.Notes).HasColumnName("notes");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.HasOne(x => x.Enrollment).WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Lesson).WithMany().HasForeignKey(x => x.LessonId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.EnrollmentId, x.AttendanceDate }).IsUnique();
        });

        modelBuilder.Entity<QuranAyahProgress>(entity =>
        {
            entity.ToTable("quran_ayah_progress", "dbo");
            entity.HasKey(x => new { x.EnrollmentId, x.SurahNumber, x.AyahNumber });
            entity.Property(x => x.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(x => x.SurahNumber).HasColumnName("surah_number");
            entity.Property(x => x.AyahNumber).HasColumnName("ayah_number");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.HasOne(x => x.Enrollment).WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranLessonSession>(entity =>
        {
            entity.ToTable("quran_lesson_sessions", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(x => x.LessonDate).HasColumnName("lesson_date");
            entity.Property(x => x.SurahNumber).HasColumnName("surah_number");
            entity.Property(x => x.StartAyah).HasColumnName("start_ayah");
            entity.Property(x => x.EndAyah).HasColumnName("end_ayah");
            entity.Property(x => x.ProgressType).HasColumnName("progress_type").HasMaxLength(20);
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.LessonNote).HasColumnName("lesson_note").HasMaxLength(500);
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.HasIndex(x => new { x.EnrollmentId, x.LessonDate }); // multiple ruku marks per day allowed
            entity.HasOne<QuranEnrollment>().WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranDatasetSource>(entity =>
        {
            entity.ToTable("quran_dataset_sources", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.SourceName).HasColumnName("source_name").HasMaxLength(255);
            entity.Property(x => x.LicenseName).HasColumnName("license_name").HasMaxLength(255);
            entity.Property(x => x.LicenseUrl).HasColumnName("license_url").HasMaxLength(1000);
            entity.Property(x => x.Version).HasColumnName("version").HasMaxLength(100);
            entity.Property(x => x.Sha256).HasColumnName("sha256").HasMaxLength(64);
            entity.Property(x => x.CopyrightNotice).HasColumnName("copyright_notice");
            entity.Property(x => x.ImportedAt).HasColumnName("imported_at");
            entity.Property(x => x.IsVerified).HasColumnName("is_verified");
        });

        modelBuilder.Entity<QuranSurah>(entity =>
        {
            entity.ToTable("quran_surahs", "dbo");
            entity.HasKey(x => x.Number);
            entity.Property(x => x.Number).HasColumnName("surah_number");
            entity.Property(x => x.SourceId).HasColumnName("source_id");
            entity.Property(x => x.ArabicName).HasColumnName("arabic_name").HasMaxLength(255);
            entity.Property(x => x.Transliteration).HasColumnName("transliteration").HasMaxLength(255);
            entity.Property(x => x.EnglishName).HasColumnName("english_name").HasMaxLength(255);
            entity.Property(x => x.AyahCount).HasColumnName("ayah_count");
            entity.HasOne(x => x.Source).WithMany(x => x.Surahs).HasForeignKey(x => x.SourceId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<QuranAyah>(entity =>
        {
            entity.ToTable("quran_ayahs", "dbo");
            entity.HasKey(x => new { x.SurahNumber, x.AyahNumber });
            entity.Property(x => x.SurahNumber).HasColumnName("surah_number");
            entity.Property(x => x.AyahNumber).HasColumnName("ayah_number");
            entity.Property(x => x.ArabicText).HasColumnName("arabic_text");
            entity.Property(x => x.UrduTranslation).HasColumnName("urdu_translation");
            entity.HasOne(x => x.Surah).WithMany(x => x.Ayahs).HasForeignKey(x => x.SurahNumber).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranRuku>(entity =>
        {
            entity.ToTable("quran_rukus", "dbo");
            entity.HasKey(x => new { x.SourceId, x.SurahNumber, x.Number });
            entity.Property(x => x.Number).HasColumnName("ruku_number");
            entity.Property(x => x.SourceId).HasColumnName("source_id");
            entity.Property(x => x.SurahNumber).HasColumnName("surah_number");
            entity.Property(x => x.StartAyah).HasColumnName("start_ayah");
            entity.Property(x => x.EndAyah).HasColumnName("end_ayah");
            entity.HasOne(x => x.Source).WithMany(x => x.Rukus).HasForeignKey(x => x.SourceId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Surah).WithMany().HasForeignKey(x => x.SurahNumber).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuranJuz>(entity =>
        {
            entity.ToTable("quran_juzs", "dbo");
            entity.HasKey(x => new { x.SourceId, x.Number });
            entity.Property(x => x.Number).HasColumnName("juz_number");
            entity.Property(x => x.SourceId).HasColumnName("source_id");
            entity.Property(x => x.SurahNumber).HasColumnName("surah_number");
            entity.Property(x => x.StartAyah).HasColumnName("start_ayah");
            entity.HasOne(x => x.Source).WithMany(x => x.Juzs).HasForeignKey(x => x.SourceId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Surah).WithMany().HasForeignKey(x => x.SurahNumber).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ServiceWaitlistEntry>(entity =>
        {
            entity.ToTable("service_waitlist", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.CustomerId).HasColumnName("customer_id");
            entity.Property(x => x.ServiceId).HasColumnName("service_id");
            entity.Property(x => x.MatchedAlimId).HasColumnName("matched_alim_id");
            entity.Property(x => x.Fiqh).HasColumnName("fiqh").HasMaxLength(50);
            entity.Property(x => x.Location).HasColumnName("location").HasMaxLength(500);
            entity.Property(x => x.RequestDate).HasColumnName("request_date");
            entity.Property(x => x.RequestTime).HasColumnName("request_time");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc");
            entity.Property(x => x.ClosedAtUtc).HasColumnName("closed_at_utc");
            entity.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.MatchedAlim).WithMany().HasForeignKey(x => x.MatchedAlimId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Service).WithMany().HasForeignKey(x => x.ServiceId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.CustomerId, x.ServiceId, x.Status }).HasDatabaseName("IX_service_waitlist_customer_service_status");
        });

        modelBuilder.Entity<ConversationMessage>(entity =>
        {
            entity.ToTable("conversation_messages", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.ServiceRequestId).HasColumnName("service_request_id");
            entity.Property(x => x.SenderId).HasColumnName("sender_id");
            entity.Property(x => x.Body).HasColumnName("body").HasMaxLength(4000);
            entity.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc");
            entity.Property(x => x.ReadAtUtc).HasColumnName("read_at_utc");
            entity.HasOne(x => x.ServiceRequest).WithMany().HasForeignKey(x => x.ServiceRequestId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Sender).WithMany().HasForeignKey(x => x.SenderId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.ServiceRequestId, x.CreatedAtUtc }).HasDatabaseName("IX_conversation_messages_request_created");
        });

        modelBuilder.Entity<SupportTicket>(entity =>
        {
            entity.ToTable("support_tickets", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.CreatedByUserId).HasColumnName("created_by_user_id");
            entity.Property(x => x.ServiceRequestId).HasColumnName("service_request_id");
            entity.Property(x => x.Category).HasColumnName("category").HasMaxLength(50);
            entity.Property(x => x.Subject).HasColumnName("subject").HasMaxLength(200);
            entity.Property(x => x.Description).HasColumnName("description").HasMaxLength(4000);
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(30);
            entity.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc");
            entity.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc");
            entity.HasOne(x => x.CreatedByUser).WithMany().HasForeignKey(x => x.CreatedByUserId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.ServiceRequest).WithMany().HasForeignKey(x => x.ServiceRequestId).OnDelete(DeleteBehavior.SetNull);
            entity.HasIndex(x => new { x.CreatedByUserId, x.CreatedAtUtc }).HasDatabaseName("IX_support_tickets_user_created");
        });

        modelBuilder.Entity<SupportTicketMessage>(entity =>
        {
            entity.ToTable("support_ticket_messages", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.TicketId).HasColumnName("ticket_id");
            entity.Property(x => x.SenderId).HasColumnName("sender_id");
            entity.Property(x => x.Body).HasColumnName("body").HasMaxLength(4000);
            entity.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc");
            entity.HasOne(x => x.Ticket).WithMany().HasForeignKey(x => x.TicketId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Sender).WithMany().HasForeignKey(x => x.SenderId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<UserBlock>(entity =>
        {
            entity.ToTable("user_blocks", "dbo");
            entity.HasKey(x => new { x.BlockerUserId, x.BlockedUserId });
            entity.Property(x => x.BlockerUserId).HasColumnName("blocker_user_id");
            entity.Property(x => x.BlockedUserId).HasColumnName("blocked_user_id");
            entity.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc");
            entity.HasOne(x => x.Blocker).WithMany().HasForeignKey(x => x.BlockerUserId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(x => x.Blocked).WithMany().HasForeignKey(x => x.BlockedUserId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<AlimVerificationDocument>(entity =>
        {
            entity.ToTable("alim_verification_documents", "dbo");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.AlimId).HasColumnName("alim_id");
            entity.Property(x => x.DocumentType).HasColumnName("document_type").HasMaxLength(80);
            entity.Property(x => x.FileName).HasColumnName("file_name").HasMaxLength(255);
            entity.Property(x => x.ContentType).HasColumnName("content_type").HasMaxLength(120);
            entity.Property(x => x.Content).HasColumnName("content");
            entity.Property(x => x.Status).HasColumnName("status").HasMaxLength(30);
            entity.Property(x => x.UploadedAtUtc).HasColumnName("uploaded_at_utc");
            entity.HasOne(x => x.Alim).WithMany().HasForeignKey(x => x.AlimId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(x => new { x.AlimId, x.UploadedAtUtc }).HasDatabaseName("IX_alim_verification_documents_alim_uploaded");
        });
    }
}

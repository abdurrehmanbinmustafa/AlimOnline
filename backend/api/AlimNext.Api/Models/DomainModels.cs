// Ye domain models application ke users aur business records ko represent karte hain.
namespace AlimNext.Api.Models;

public class User
{
    public int Id { get; set; }
    public string Role { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public byte[] PasswordHash { get; set; } = Array.Empty<byte>();
    public string? Phone { get; set; }
    public string? AvatarUrl { get; set; }
    public int? Age { get; set; }
    // Male/Female; purane accounts mein khaali ho sakta hai jab tak set na karein.
    public string? Gender { get; set; }
    public string? City { get; set; }
    public string? Fiqh { get; set; }
    public int? ReferredByUserId { get; set; }
    public string? ReferralCode { get; set; }
    public bool ShowPhoneToCustomers { get; set; } = true;
    public bool ShowEmailToCustomers { get; set; } = true;
    public bool ShowExactLocationToCustomers { get; set; }
    public bool NotifyServiceUpdates { get; set; } = true;
    public bool NotifyDelegations { get; set; } = true;
    public bool NotifyQuranUpdates { get; set; } = true;
    public bool NotifyReviews { get; set; } = true;
    public bool NotifyReminders { get; set; } = true;
    public bool Reminder24HoursBefore { get; set; } = true;
    public bool Reminder1HourBefore { get; set; } = true;
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public AlimProfile? AlimProfile { get; set; }
}

public class PasswordResetToken
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? UsedAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public User? User { get; set; }
}

public class AlimProfile
{
    public int UserId { get; set; }
    public string? Bio { get; set; }
    public int? ExperienceYears { get; set; }
    public string? Qualification { get; set; }
    public decimal RatingAvg { get; set; }
    public int RatingCount { get; set; }
    public string? Area { get; set; }
    public string? CoverageCities { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public decimal SearchRadiusKm { get; set; } = 25;
    public int BookingBufferMinutes { get; set; }
    public decimal TravelFeePerKm { get; set; }
    public TimeOnly? FajrTime { get; set; }
    public TimeOnly? FajrEndTime { get; set; }
    public TimeOnly? DhuhrTime { get; set; }
    public TimeOnly? DhuhrEndTime { get; set; }
    public TimeOnly? JummahTime { get; set; }
    public TimeOnly? JummahEndTime { get; set; }
    public TimeOnly? AsrTime { get; set; }
    public TimeOnly? AsrEndTime { get; set; }
    public TimeOnly? MaghribTime { get; set; }
    public TimeOnly? MaghribEndTime { get; set; }
    public TimeOnly? IshaTime { get; set; }
    public TimeOnly? IshaEndTime { get; set; }
    // Alim khud profile se available / not available set karta hai.
    public bool IsAvailable { get; set; } = true;
    // Weekend (Saturday/Sunday) off: weekend booking nahi hogi.
    public bool WeekendOff { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public User? User { get; set; }
}

public class Service
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int? DurationMinutes { get; set; }
    public decimal? Price { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public class AlimService
{
    public int AlimUserId { get; set; }
    public int ServiceId { get; set; }
    public decimal? PriceOverride { get; set; }

    public User? Alim { get; set; }
    public Service? Service { get; set; }
}

public class AlimLanguage
{
    public int AlimUserId { get; set; }
    public string Language { get; set; } = string.Empty;

    public User? Alim { get; set; }
}

public class AlimAvailability
{
    public int Id { get; set; }
    public int AlimUserId { get; set; }
    public bool IsRecurring { get; set; }
    public byte? Weekday { get; set; }
    public TimeOnly? StartTime { get; set; }
    public TimeOnly? EndTime { get; set; }
    public DateTime? StartDateTime { get; set; }
    public DateTime? EndDateTime { get; set; }
    public bool IsBooked { get; set; }
    public string? BlockReason { get; set; }
    public DateTime CreatedAt { get; set; }

    public User? Alim { get; set; }
}

public class ServiceRequest
{
    public int Id { get; set; }
    public int CustomerId { get; set; }
    public int? AlimId { get; set; }
    public int? ServiceId { get; set; }
    public string? Fiqh { get; set; }
    public string? Location { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public DateOnly? RequestDate { get; set; }
    public TimeOnly? RequestTime { get; set; }
    public string Status { get; set; } = "pending";
    public string? Notes { get; set; }
    public bool IsRecurring { get; set; }
    public string? RecurrenceType { get; set; }
    public byte? RecurrenceDay { get; set; }
    public byte? RecurrenceDate { get; set; }
    public DateOnly? StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public int? ParentRequestId { get; set; }
    public Guid? RequestGroupId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public User? Customer { get; set; }
    public User? Alim { get; set; }
    public Service? Service { get; set; }
    public ServiceRequest? ParentRequest { get; set; }
    public ICollection<ServiceRequest> Occurrences { get; set; } = [];
}

public class Appointment
{
    public int Id { get; set; }
    public int ServiceRequestId { get; set; }
    public DateTime ScheduledAt { get; set; }
    public int? DurationMinutes { get; set; }
    public string Status { get; set; } = "scheduled";
    public bool AlimFeedbackSkipped { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public ServiceRequest? ServiceRequest { get; set; }
}

public class AppointmentRescheduleRequest
{
    public int Id { get; set; }
    public int AppointmentId { get; set; }
    public int RequestedByUserId { get; set; }
    public DateTime ProposedScheduledAt { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string Status { get; set; } = "pending";
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? RespondedAtUtc { get; set; }
    public Appointment? Appointment { get; set; }
    public User? RequestedByUser { get; set; }
}

public class ServiceDelegation
{
    public int Id { get; set; }
    public int AppointmentId { get; set; }
    public int ServiceRequestId { get; set; }
    public int OriginalAlimId { get; set; }
    public int SubstituteAlimId { get; set; }
    public int CustomerId { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string? SubstituteNote { get; set; }
    public DateTime? ProposedScheduledAt { get; set; }
    public string Status { get; set; } = "pending_substitute";
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? SubstituteRespondedAt { get; set; }
    public DateTime? CustomerRespondedAt { get; set; }
    public Appointment? Appointment { get; set; }
    public ServiceRequest? ServiceRequest { get; set; }
    public User? OriginalAlim { get; set; }
    public User? SubstituteAlim { get; set; }
    public User? Customer { get; set; }
}

public class Review
{
    public int Id { get; set; }
    public int? AppointmentId { get; set; }
    public int? ReviewerId { get; set; }
    public int RevieweeId { get; set; }
    public byte Rating { get; set; }
    public string? Comment { get; set; }
    public DateTime CreatedAt { get; set; }

    public User? Reviewer { get; set; }
    public User? Reviewee { get; set; }
}

public class FavoriteAlim
{
    public int CustomerId { get; set; }
    public int AlimId { get; set; }
    public DateTime CreatedAt { get; set; }

    public User? Customer { get; set; }
    public User? Alim { get; set; }
}

// Parent ke bache: ek parent ek se zyada bache add kar sakta hai,
// har bache ki enrollment/attendance/ruku alag track hoti hai.
public class QuranChild
{
    public int Id { get; set; }
    public int ParentId { get; set; }
    public string Name { get; set; } = string.Empty;
    public int Age { get; set; }
    public string Gender { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public User? Parent { get; set; }
}

public class QuranEnrollment
{
    public int Id { get; set; }
    public int StudentId { get; set; }
    public int? ChildId { get; set; }
    public int TeacherId { get; set; }
    public bool IsActive { get; set; }
    public string Status { get; set; } = "pending";
    public int? StudentAge { get; set; }
    public string? StudentName { get; set; }
    public string? StudentGender { get; set; }
    // Parent ke selected course types, comma-separated:
    // Qirat,Memorization,Recitation (purani enrollment mein null).
    public string? CourseTypes { get; set; }
    // Parent ki custom cheez jo type ki, maslan Qaida (null = nahi likhi).
    public string? CustomCourse { get; set; }
    public string? Location { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public byte? ScheduleDay { get; set; }
    public TimeOnly? ScheduleTime { get; set; }
    public string? Notes { get; set; }
    public string? GuardianName { get; set; }
    public string? GuardianPhone { get; set; }
    public string? GuardianEmail { get; set; }
    public DateTime RequestedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public User? Student { get; set; }
    public User? Teacher { get; set; }
    public QuranChild? Child { get; set; }
}

public class ServiceWaitlistEntry
{
    public int Id { get; set; }
    public int CustomerId { get; set; }
    public int ServiceId { get; set; }
    public int? MatchedAlimId { get; set; }
    public string? Fiqh { get; set; }
    public string? Location { get; set; }
    public DateOnly? RequestDate { get; set; }
    public TimeOnly? RequestTime { get; set; }
    public string Status { get; set; } = "open";
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? ClosedAtUtc { get; set; }
    public User? Customer { get; set; }
    public User? MatchedAlim { get; set; }
    public Service? Service { get; set; }
}

public class ConversationMessage
{
    public int Id { get; set; }
    public int ServiceRequestId { get; set; }
    public int SenderId { get; set; }
    public string Body { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? ReadAtUtc { get; set; }
    public ServiceRequest? ServiceRequest { get; set; }
    public User? Sender { get; set; }
}

public class SupportTicket
{
    public int Id { get; set; }
    public int CreatedByUserId { get; set; }
    public int? ServiceRequestId { get; set; }
    public string Category { get; set; } = "General";
    public string Subject { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Status { get; set; } = "Open";
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public User? CreatedByUser { get; set; }
    public ServiceRequest? ServiceRequest { get; set; }
}

public class SupportTicketMessage
{
    public int Id { get; set; }
    public int TicketId { get; set; }
    public int SenderId { get; set; }
    public string Body { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; }
    public SupportTicket? Ticket { get; set; }
    public User? Sender { get; set; }
}

public class UserBlock
{
    public int BlockerUserId { get; set; }
    public int BlockedUserId { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public User? Blocker { get; set; }
    public User? Blocked { get; set; }
}

public class AlimVerificationDocument
{
    public int Id { get; set; }
    public int AlimId { get; set; }
    public string DocumentType { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public byte[] Content { get; set; } = [];
    public string Status { get; set; } = "Pending review";
    public DateTime UploadedAtUtc { get; set; }
    public User? Alim { get; set; }
}

public class QuranEnrollmentScheduleDay
{
    public int EnrollmentId { get; set; }
    public byte DayOfWeek { get; set; }
    public TimeOnly? ScheduleTime { get; set; }
    public QuranEnrollment? Enrollment { get; set; }
}

public class QuranClassDelegation
{
    public int Id { get; set; }
    public int EnrollmentId { get; set; }
    public int OriginalAlimId { get; set; }
    public int SubstituteAlimId { get; set; }
    public DateOnly StartsOn { get; set; }
    public DateOnly? EndsOn { get; set; }
    public bool IsPermanent { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string Status { get; set; } = "pending_substitute";
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public QuranEnrollment? Enrollment { get; set; }
}

public class QuranScheduleChangeRequest
{
    public int Id { get; set; }
    public int EnrollmentId { get; set; }
    public string ProposedScheduleJson { get; set; } = "[]";
    public string Status { get; set; } = "Pending";
    public DateTime RequestedAt { get; set; }
    public DateTime? RespondedAt { get; set; }
    public QuranEnrollment? Enrollment { get; set; }
}

public class QuranLesson
{
    public int Id { get; set; }
    public int EnrollmentId { get; set; }
    public int StudentId { get; set; }
    public int TeacherId { get; set; }
    public string LessonTitle { get; set; } = string.Empty;
    public string LessonType { get; set; } = "Quran";
    public string? LessonReference { get; set; }
    public DateOnly LessonDate { get; set; }
    public string Status { get; set; } = "In Progress";
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public QuranEnrollment? Enrollment { get; set; }
}

public class QuranAttendance
{
    public int Id { get; set; }
    public int EnrollmentId { get; set; }
    public int StudentId { get; set; }
    public int TeacherId { get; set; }
    public int? LessonId { get; set; }
    public DateOnly AttendanceDate { get; set; }
    public string Status { get; set; } = "Present";
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; }

    public QuranEnrollment? Enrollment { get; set; }
    public QuranLesson? Lesson { get; set; }
}

public class QuranAyahProgress
{
    public int EnrollmentId { get; set; }
    public byte SurahNumber { get; set; }
    public short AyahNumber { get; set; }
    public string Status { get; set; } = "In Progress";
    public DateTime UpdatedAt { get; set; }
    public QuranEnrollment? Enrollment { get; set; }
}

public class QuranLessonSession
{
    public int Id { get; set; }
    public int EnrollmentId { get; set; }
    public DateOnly LessonDate { get; set; }
    public byte SurahNumber { get; set; }
    public short StartAyah { get; set; }
    public short EndAyah { get; set; }
    public string ProgressType { get; set; } = "Ayat";
    public string Status { get; set; } = "In Progress";
    // Per-lesson description: what was taught (Dua, Qirat, extra...).
    public string? LessonNote { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class QuranDatasetSource
{
    public int Id { get; set; }
    public string SourceName { get; set; } = string.Empty;
    public string LicenseName { get; set; } = string.Empty;
    public string LicenseUrl { get; set; } = string.Empty;
    public string Version { get; set; } = string.Empty;
    public string Sha256 { get; set; } = string.Empty;
    public string? CopyrightNotice { get; set; }
    public DateTime ImportedAt { get; set; }
    public bool IsVerified { get; set; }
    public ICollection<QuranSurah> Surahs { get; set; } = [];
    public ICollection<QuranRuku> Rukus { get; set; } = [];
    public ICollection<QuranJuz> Juzs { get; set; } = [];
}

public class QuranSurah
{
    public byte Number { get; set; }
    public int SourceId { get; set; }
    public string ArabicName { get; set; } = string.Empty;
    public string Transliteration { get; set; } = string.Empty;
    public string EnglishName { get; set; } = string.Empty;
    public short AyahCount { get; set; }
    public QuranDatasetSource? Source { get; set; }
    public ICollection<QuranAyah> Ayahs { get; set; } = [];
}

public class QuranAyah
{
    public byte SurahNumber { get; set; }
    public short AyahNumber { get; set; }
    public string ArabicText { get; set; } = string.Empty;
    public string UrduTranslation { get; set; } = string.Empty;
    public QuranSurah? Surah { get; set; }
}

public class QuranRuku
{
    public short Number { get; set; }
    public int SourceId { get; set; }
    public byte SurahNumber { get; set; }
    public short StartAyah { get; set; }
    public short EndAyah { get; set; }
    public QuranDatasetSource? Source { get; set; }
    public QuranSurah? Surah { get; set; }
}

public class QuranJuz
{
    public byte Number { get; set; }
    public int SourceId { get; set; }
    public byte SurahNumber { get; set; }
    public short StartAyah { get; set; }
    public QuranDatasetSource? Source { get; set; }
    public QuranSurah? Surah { get; set; }
}

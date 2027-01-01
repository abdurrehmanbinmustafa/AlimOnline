// Ye DTO classes frontend request aur API response ka data shape define karti hain.
namespace AlimNext.Api.Dtos;

public class RegisterRequest
{
    public string Role { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public string? Phone { get; set; }
    public int? Age { get; set; }
    public string? Gender { get; set; }
    public string? City { get; set; }
    public string? Fiqh { get; set; }
    public string? ReferralCode { get; set; }
    public string? Bio { get; set; }
    public int? ExperienceYears { get; set; }
    public string? Area { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
}

public class LoginRequest
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public class ForgotPasswordRequest
{
    public string Email { get; set; } = string.Empty;
}

public class ResetPasswordRequest
{
    public string Email { get; set; } = string.Empty;
    public string Token { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}

public class DeleteAccountRequest
{
    public string Password { get; set; } = string.Empty;
}

public class SessionUserDto
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public string Role { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public int? Age { get; set; }
    public string? Gender { get; set; }
    public string? City { get; set; }
    public string? Fiqh { get; set; }
    public string? ReferralCode { get; set; }
}

public class RegisterResponse
{
    public int UserId { get; set; }
    public SessionUserDto User { get; set; } = new();
}

public class ServiceUpsertRequest
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int? DurationMinutes { get; set; }
    public decimal? Price { get; set; }
    public bool IsActive { get; set; } = true;
}

public class ServiceRequestCreateRequest
{
    public int CustomerId { get; set; }
    public int? AlimId { get; set; }
    public List<int>? AlimIds { get; set; }
    public int? ServiceId { get; set; }
    public string? Fiqh { get; set; }
    public string? LocationAddress { get; set; }
    public string? Location { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public string? RequestDate { get; set; }
    public string? RequestTime { get; set; }
    public string? Notes { get; set; }
    public bool IsRecurring { get; set; }
    public string? RecurrenceType { get; set; }
    public byte? RecurrenceDay { get; set; }
    public byte? RecurrenceDate { get; set; }
    public string? StartDate { get; set; }
    public string? EndDate { get; set; }
}

public class ServiceRequestStatusUpdateRequest
{
    public string Status { get; set; } = string.Empty;
}

public class ServiceRequestEditRequest
{
    public int CustomerId { get; set; }
    public string? RequestDate { get; set; }
    public string? RequestTime { get; set; }
    public string? LocationAddress { get; set; }
    public string? Notes { get; set; }
    public bool ApplyToSeries { get; set; }
}

public class ServiceRequestAcceptRequest
{
    public int? AlimId { get; set; }
    public int? DurationMinutes { get; set; }
}

public class AppointmentCreateRequest
{
    public int CustomerId { get; set; }
    public int? AlimId { get; set; }
    public int? ServiceId { get; set; }
    public int? ServiceRequestId { get; set; }
    public string? AppointmentDate { get; set; }
    public string? AppointmentTime { get; set; }
    public DateTime? ScheduledAt { get; set; }
    public int? DurationMinutes { get; set; }
    public string? Notes { get; set; }
}

public class AppointmentStatusUpdateRequest
{
    public int UserId { get; set; }
    public string Status { get; set; } = string.Empty;
    public bool SkipFeedback { get; set; }
    public string? CancellationReason { get; set; }
    public bool ApplyToSeries { get; set; }
}

public class AppointmentRescheduleCreateRequest
{
    public int AppointmentId { get; set; }
    public int UserId { get; set; }
    public DateTime ProposedScheduledAt { get; set; }
    public string Reason { get; set; } = string.Empty;
}

public class AppointmentRescheduleDecisionRequest
{
    public int UserId { get; set; }
    public string Decision { get; set; } = string.Empty;
    public bool IsRecurring { get; set; }
}

public class ReviewCreateRequest
{
    public int? ReviewerId { get; set; }
    public int? CustomerId { get; set; }
    public int RevieweeId { get; set; }
    public int? AlimId { get; set; }
    public int? AppointmentId { get; set; }
    public byte Rating { get; set; }
    public string? Comment { get; set; }
    public string? ReviewText { get; set; }
}

public class AlimProfileUpsertRequest
{
    public int UserId { get; set; }
    public string? Bio { get; set; }
    public int? ExperienceYears { get; set; }
    public string? Languages { get; set; }
    public string? Area { get; set; }
    public string? CoverageCities { get; set; }
    public string? City { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public decimal? SearchRadiusKm { get; set; }
    public int? BookingBufferMinutes { get; set; }
    public decimal? TravelFeePerKm { get; set; }
    public string? AvailableTime { get; set; }
    public string? Qualification { get; set; }
    public string? Fiqh { get; set; }
    public string? Gender { get; set; }
    public List<string>? Services { get; set; }
    public Dictionary<string, decimal?>? ServicePrices { get; set; }
    public string? FajrTime { get; set; }
    public string? FajrEndTime { get; set; }
    public string? DhuhrTime { get; set; }
    public string? DhuhrEndTime { get; set; }
    public string? JummahTime { get; set; }
    public string? JummahEndTime { get; set; }
    public string? AsrTime { get; set; }
    public string? AsrEndTime { get; set; }
    public string? MaghribTime { get; set; }
    public string? MaghribEndTime { get; set; }
    public string? IshaTime { get; set; }
    public string? IshaEndTime { get; set; }
    public bool? IsAvailable { get; set; }
    public bool? WeekendOff { get; set; }
}

public class AlimAvailabilityStatusRequest
{
    public bool? IsAvailable { get; set; }
    public bool? WeekendOff { get; set; }
}

public class QuranTeacherTransferRequest
{
    public int ParentId { get; set; }
    public int NewTeacherId { get; set; }
}

public class QuranScheduleUpdateRequest
{
    public int ParentId { get; set; }
    public List<QuranScheduleDayDto> ScheduleDays { get; set; } = [];
}

public class AlimServiceUpsertRequest
{
    public int AlimUserId { get; set; }
    public int ServiceId { get; set; }
    public decimal? PriceOverride { get; set; }
}

public class AlimLanguageUpsertRequest
{
    public int AlimUserId { get; set; }
    public string Language { get; set; } = string.Empty;
}

public class AlimAvailabilityUpsertRequest
{
    public int AlimId { get; set; }
    public int AlimUserId { get; set; }
    public int DayOfWeek { get; set; }
    public byte? Weekday { get; set; }
    public string? StartTime { get; set; }
    public string? EndTime { get; set; }
    public DateTime? StartDateTime { get; set; }
    public DateTime? EndDateTime { get; set; }
    public bool IsRecurring { get; set; }
}

public class AvailabilityBlockRequest
{
    public int AlimId { get; set; }
    public DateTime StartDateTime { get; set; }
    public DateTime EndDateTime { get; set; }
    public string? Reason { get; set; }
}

public class ProfileUpdateRequest
{
    public string? FullName { get; set; }
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public string? Phone { get; set; }
    public string? AvatarUrl { get; set; }
    public int? Age { get; set; }
    public string? Gender { get; set; }
    public string? City { get; set; }
    public string? Fiqh { get; set; }
    public bool? ShowPhoneToCustomers { get; set; }
    public bool? ShowEmailToCustomers { get; set; }
    public bool? ShowExactLocationToCustomers { get; set; }
    public bool? NotifyServiceUpdates { get; set; }
    public bool? NotifyDelegations { get; set; }
    public bool? NotifyQuranUpdates { get; set; }
    public bool? NotifyReviews { get; set; }
    public bool? NotifyReminders { get; set; }
}

public class NotificationPreferencesUpdateRequest
{
    public bool NotifyServiceUpdates { get; set; }
    public bool NotifyDelegations { get; set; }
    public bool NotifyQuranUpdates { get; set; }
    public bool NotifyReviews { get; set; }
    public bool NotifyReminders { get; set; }
    public bool Reminder24HoursBefore { get; set; } = true;
    public bool Reminder1HourBefore { get; set; } = true;
}

public class AlimCardDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public string Initials { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public string Distance { get; set; } = string.Empty;
    public string? DistanceLabel { get; set; }
    public decimal Rating { get; set; }
    public int Reviews { get; set; }
    public bool TrustedReviewer { get; set; }
    public string Time { get; set; } = string.Empty;
    public string Area { get; set; } = string.Empty;
    public string? Gender { get; set; }
    // Female Alim = Aalima, warna Alim.
    public string Title { get; set; } = "Alim";
    public string Fiqh { get; set; } = string.Empty;
    public string Experience { get; set; } = string.Empty;
    public int? ExperienceYears { get; set; }
    public string Languages { get; set; } = string.Empty;
    public string Bio { get; set; } = string.Empty;
    public string? Qualification { get; set; }
    public List<AlimAvailabilityDto> Availability { get; set; } = [];
    public string? AreaLocation { get; set; }
    public string? City { get; set; }
    public string? CoverageCities { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public double? DistanceKm { get; set; }
    public decimal SearchRadiusKm { get; set; }
    public int BookingBufferMinutes { get; set; }
    public decimal TravelFeePerKm { get; set; }
    public bool IsWithinSearchRadius { get; set; }
    public List<string> Services { get; set; } = [];
    public List<AlimServicePriceDto> ServicePrices { get; set; } = [];
    public List<AlimReviewDto> ReviewsList { get; set; } = [];
    public List<PrayerTimeDto> PrayerTimes { get; set; } = [];
    public string? PrayerTimeConflict { get; set; }
    public bool IsAvailable { get; set; } = true;
    public bool WeekendOff { get; set; }
}

public class AlimServicePriceDto
{
    public int ServiceId { get; set; }
    public string ServiceName { get; set; } = string.Empty;
    public decimal? Price { get; set; }
    public decimal? PriceOverride { get; set; }
}

public class PrayerTimeDto
{
    public string Name { get; set; } = string.Empty;
    public string Time { get; set; } = string.Empty;
    public string? EndTime { get; set; }
}

public class AlimAvailabilityDto
{
    public int Id { get; set; }
    public int DayOfWeek { get; set; }
    public string Day { get; set; } = string.Empty;
    public string StartTime { get; set; } = string.Empty;
    public string EndTime { get; set; } = string.Empty;
    public bool IsRecurring { get; set; }
    public DateTime? StartDateTime { get; set; }
    public DateTime? EndDateTime { get; set; }
}

public class FavoriteRequest
{
    public int CustomerId { get; set; }
}

public class QuranChildRequest
{
    public int ParentId { get; set; }
    public string Name { get; set; } = string.Empty;
    public int Age { get; set; }
    public string Gender { get; set; } = string.Empty;
}

public class QuranEnrollmentRequest
{
    public int StudentId { get; set; }
    public int TeacherId { get; set; }
    public int? ChildId { get; set; }
    public int? StudentAge { get; set; }
    public string? StudentName { get; set; }
    public string? StudentGender { get; set; }
    public List<string>? CourseTypes { get; set; }
    public string? CustomCourse { get; set; }
    public string? Location { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public byte? ScheduleDay { get; set; }
    public List<byte>? ScheduleDays { get; set; }
    public string? ScheduleTime { get; set; }
    public string? Notes { get; set; }
    public string? GuardianName { get; set; }
    public string? GuardianPhone { get; set; }
    public string? GuardianEmail { get; set; }
}

public class WaitlistCreateRequest
{
    public int CustomerId { get; set; }
    public int ServiceId { get; set; }
    public string? Fiqh { get; set; }
    public string? Location { get; set; }
    public string? RequestDate { get; set; }
    public string? RequestTime { get; set; }
}

public class MessageCreateRequest
{
    public int UserId { get; set; }
    public int ServiceRequestId { get; set; }
    public string Body { get; set; } = string.Empty;
}

public class SupportTicketCreateRequest
{
    public int UserId { get; set; }
    public int? ServiceRequestId { get; set; }
    public string Category { get; set; } = "General";
    public string Subject { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}

public class VerificationDocumentRequest
{
    public int AlimId { get; set; }
    public string DocumentType { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public string Base64Content { get; set; } = string.Empty;
}

public class QuranScheduleDayDto
{
    public byte DayOfWeek { get; set; }
    public string? ScheduleTime { get; set; }
}

public class QuranScheduleChangeRequestDto
{
    public int TeacherId { get; set; }
    public List<QuranScheduleDayDto> ScheduleDays { get; set; } = [];
}

public class QuranScheduleChangeDecision
{
    public string Status { get; set; } = string.Empty;
}

public class QuranLessonRequest
{
    public int StudentId { get; set; }
    public int? EnrollmentId { get; set; }
    public string LessonTitle { get; set; } = string.Empty;
    public string LessonType { get; set; } = "Quran";
    public string? LessonReference { get; set; }
    public string? LessonDate { get; set; }
    public string Status { get; set; } = "In Progress";
    public string? Notes { get; set; }
}

public class QuranAyahProgressRequest
{
    public int StudentId { get; set; }
    public int? EnrollmentId { get; set; }
    public byte SurahNumber { get; set; }
    public short StartAyah { get; set; }
    // Set when the ruku ends in a different surah than it starts.
    public byte? EndSurahNumber { get; set; }
    public short EndAyah { get; set; }
    public string ProgressType { get; set; } = "Ayat";
    public string Status { get; set; } = "In Progress";
    public string? LessonDate { get; set; }
    // Optional per-lesson description (what was taught today).
    public string? LessonNote { get; set; }
}

public class QuranLessonNoteRequest
{
    public string? LessonNote { get; set; }
}

public class QuranAttendanceRequest
{
    public int StudentId { get; set; }
    public int? EnrollmentId { get; set; }
    public int? LessonId { get; set; }
    public string? AttendanceDate { get; set; }
    public string Status { get; set; } = "Present";
    public string? Notes { get; set; }
}

public class QuranAlimAbsenceRequest
{
    public List<int> StudentIds { get; set; } = [];
    public List<int> EnrollmentIds { get; set; } = [];
    public string? AttendanceDate { get; set; }
    public string? Notes { get; set; }
}

public class QuranStudentAbsenceRequest
{
    public int StudentId { get; set; }
    public string? AttendanceDate { get; set; }
    public string? Notes { get; set; }
}

public class QuranTeacherProfileRequest
{
    public string? FullName { get; set; }
    public string? Bio { get; set; }
    public int? ExperienceYears { get; set; }
    public string? Area { get; set; }
    public string? City { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
}

public class QuranRequestDecision
{
    public string Status { get; set; } = string.Empty;
}

public class AlimReviewDto
{
    public int Rating { get; set; }
    public string? Comment { get; set; }
    public DateTime CreatedAt { get; set; }
}
